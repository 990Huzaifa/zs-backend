import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import {
  CreateVendorInvoiceDto,
  EligibleVendorPurchaseQueryDto,
  RemoveVendorInvoiceProofImageDto,
  UpdateVendorInvoiceDto,
  VendorInvoiceListQueryDto,
} from '../auth/dto/vendor-invoice.dto';
import { ActivityActorContext } from '../common/activity/activity-context';
import { S3Service } from '../common/s3/s3.service';
import {
  extractTripCode,
  formatVendorInvoiceLineDescription,
} from '../common/utils/ledger-description.util';
import {
  nextSerialCode,
  VENDOR_INVOICE_PREFIX,
  VOUCHER_CODE_PAD,
} from '../common/utils/serial-code.util';
import { COA_PARENT_CODES } from '../database/chart-of-accounts/constants/coa-parent-codes';
import {
  ActivityAction,
  ActivityModule,
} from '../database/entities/activity.entity';
import {
  ChartOfAccount,
  ChartOfAccountKind,
} from '../database/entities/chart-of-account.entity';
import {
  AccountTransactionReferenceType,
  EntryType,
  Transaction,
} from '../database/entities/transaction.entity';
import {
  VendorInvoice,
  VendorInvoiceItem,
  VendorInvoiceStatus,
} from '../database/entities/vendor/vendor-invoice.entity';
import {
  Vendor,
  VendorStatus,
} from '../database/entities/vendor/vendor.entity';
import { Trip, TripPumpExpense } from '../database/entities/trip.entity';
import { ActivitiesService } from './activities.service';
import { ChartOfAccountsService } from './chart-of-accounts.service';
import { TransactionsService } from './transactions.service';

@Injectable()
export class VendorInvoicesService {
  constructor(
    @InjectRepository(VendorInvoice)
    private readonly invoiceRepo: Repository<VendorInvoice>,
    @InjectRepository(VendorInvoiceItem)
    private readonly itemRepo: Repository<VendorInvoiceItem>,
    @InjectRepository(Vendor)
    private readonly vendorRepo: Repository<Vendor>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(TripPumpExpense)
    private readonly pumpExpenseRepo: Repository<TripPumpExpense>,
    @InjectRepository(Trip)
    private readonly tripRepo: Repository<Trip>,
    private readonly dataSource: DataSource,
    private readonly activitiesService: ActivitiesService,
    private readonly chartOfAccountsService: ChartOfAccountsService,
    private readonly transactionsService: TransactionsService,
    private readonly s3Service: S3Service,
  ) {}

  async create(dto: CreateVendorInvoiceDto, activity?: ActivityActorContext) {
    const createdBy = activity?.actor?.id;
    if (!createdBy) {
      throw new BadRequestException(
        'Authenticated user is required to create a vendor invoice',
      );
    }

    await this.ensureVendor(dto.vendorId);
    const transactions = await this.resolveLinkableTransactions(
      dto.transactionIds,
    );
    const totalAmount = this.sumTransactionAmounts(transactions);
    if (totalAmount <= 0) {
      throw new BadRequestException(
        'Linked transactions must have a positive amount',
      );
    }

    const invoiceNumber = await this.generateUniqueInvoiceNumber();
    const proofImages = this.normalizeProofImages(dto.proofImages);

    const savedId = await this.dataSource.transaction(async (manager) => {
      const invoice = await manager.save(
        manager.create(VendorInvoice, {
          vendorId: dto.vendorId,
          invoiceNumber,
          invoiceDate: this.toDateOnly(dto.invoiceDate),
          description: this.nullableTrim(dto.description),
          remarks: this.nullableTrim(dto.remarks),
          proofImages,
          totalAmount: totalAmount.toFixed(2) as unknown as number,
          status: VendorInvoiceStatus.PENDING,
          createdBy,
        }),
      );

      await manager.save(
        transactions.map((tx) =>
          manager.create(VendorInvoiceItem, {
            vendorInvoiceId: invoice.id,
            transactionId: tx.id,
          }),
        ),
      );

      // LEDGER_ONLY summary is posted only on approve — not on create.
      return invoice.id;
    });

    await this.activitiesService.logAction(
      {
        action: ActivityAction.CREATE,
        module: ActivityModule.FINANCE,
        entityType: 'VendorInvoice',
        entityId: savedId,
        record: invoiceNumber,
        description: `Created vendor invoice ${invoiceNumber}`,
        metadata: {
          vendorId: dto.vendorId,
          itemCount: transactions.length,
          totalAmount,
        },
      },
      activity,
    );

    return this.findOne(savedId);
  }

  async findAll(query: VendorInvoiceListQueryDto) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const qb = this.invoiceRepo
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.vendor', 'vendor')
      .leftJoinAndSelect('invoice.createdByUser', 'createdByUser')
      .orderBy('invoice.invoiceDate', 'DESC')
      .addOrderBy('invoice.createdAt', 'DESC')
      .skip(skip)
      .take(limit);

    if (query.status) {
      qb.andWhere('invoice.status = :status', { status: query.status });
    }
    if (query.vendorId) {
      qb.andWhere('invoice.vendorId = :vendorId', { vendorId: query.vendorId });
    }
    if (query.dateFrom) {
      qb.andWhere('invoice.invoiceDate >= :dateFrom', {
        dateFrom: query.dateFrom.slice(0, 10),
      });
    }
    if (query.dateTo) {
      qb.andWhere('invoice.invoiceDate <= :dateTo', {
        dateTo: query.dateTo.slice(0, 10),
      });
    }

    const search = query.search?.trim();
    if (search) {
      qb.andWhere(
        `(
          invoice.invoiceNumber ILIKE :search
          OR invoice.description ILIKE :search
          OR invoice.remarks ILIKE :search
          OR vendor.vendorName ILIKE :search
          OR vendor.ownerName ILIKE :search
          OR vendor.email ILIKE :search
        )`,
        { search: `%${search}%` },
      );
    }

    const [rows, total] = await qb.getManyAndCount();
    const summary = await this.buildListSummary(query);

    return {
      data: rows.map((row) => this.toListResponse(row)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
      summary,
    };
  }

  async findOne(id: string) {
    return this.buildDetailResponse(await this.findByIdOrFail(id));
  }

  /**
   * Unbilled purchase / payable ACCOUNTING rows on vendor leaf
   * (showInLedger=false) — for Step B invoice creation picker.
   */
  async listEligiblePurchases(query: EligibleVendorPurchaseQueryDto) {
    const vendor = await this.ensureVendor(query.vendorId);
    const partyAcc = await this.resolveVendorPartyAccount(vendor);

    const qb = this.transactionRepo
      .createQueryBuilder('tx')
      .where('tx.chartOfAccountId = :coaId', { coaId: partyAcc.id })
      .andWhere('tx.entryType = :entryType', {
        entryType: EntryType.ACCOUNTING,
      })
      .andWhere('tx.showInLedger = false')
      .andWhere('COALESCE(tx.creditAmount, 0) > 0')
      .andWhere(
        `NOT EXISTS (
          SELECT 1 FROM vendor_invoice_items vii
          INNER JOIN vendor_invoices vi ON vi.id = vii."vendorInvoiceId"
          WHERE vii."transactionId" = tx.id
            AND vi.status != :cancelled
        )`,
        { cancelled: VendorInvoiceStatus.CANCELLED },
      )
      .orderBy('tx.transactionDate', 'ASC')
      .addOrderBy('tx.createdAt', 'ASC');

    if (query.dateFrom) {
      qb.andWhere('tx.transactionDate >= :dateFrom', {
        dateFrom: query.dateFrom.slice(0, 10),
      });
    }
    if (query.dateTo) {
      qb.andWhere('tx.transactionDate <= :dateTo', {
        dateTo: query.dateTo.slice(0, 10),
      });
    }

    const rows = await qb.getMany();
    const totalAmount = this.roundMoney(
      rows.reduce((sum, tx) => sum + (Number(tx.creditAmount) || 0), 0),
    );

    return {
      vendorId: vendor.id,
      partyAccount: {
        id: partyAcc.id,
        code: partyAcc.code,
        name: partyAcc.name,
      },
      filters: {
        dateFrom: query.dateFrom?.slice(0, 10) ?? null,
        dateTo: query.dateTo?.slice(0, 10) ?? null,
      },
      totalAmount,
      data: rows.map((tx) => ({
        id: tx.id,
        transactionDate: tx.transactionDate,
        referenceType: tx.referenceType,
        referenceId: tx.referenceId,
        description: tx.description ?? null,
        creditAmount: Number(tx.creditAmount || 0).toFixed(2),
        entryType: tx.entryType,
        showInLedger: tx.showInLedger,
      })),
    };
  }

  async update(
    id: string,
    dto: UpdateVendorInvoiceDto,
    activity?: ActivityActorContext,
  ) {
    const invoice = await this.findByIdOrFail(id);
    this.assertEditable(invoice);

    await this.ensureVendor(invoice.vendorId);

    if (dto.invoiceDate !== undefined) {
      invoice.invoiceDate = this.toDateOnly(dto.invoiceDate);
    }
    if (dto.description !== undefined) {
      invoice.description = this.nullableTrim(dto.description);
    }
    if (dto.remarks !== undefined) {
      invoice.remarks = this.nullableTrim(dto.remarks);
    }
    if (dto.proofImages !== undefined) {
      invoice.proofImages = this.normalizeProofImages(dto.proofImages);
    }

    await this.dataSource.transaction(async (manager) => {
      const invoiceRepo = manager.getRepository(VendorInvoice);
      const itemRepo = manager.getRepository(VendorInvoiceItem);

      if (dto.transactionIds !== undefined) {
        const transactions = await this.resolveLinkableTransactions(
          dto.transactionIds,
          invoice.id,
        );
        const totalAmount = this.sumTransactionAmounts(transactions);
        if (totalAmount <= 0) {
          throw new BadRequestException(
            'Linked transactions must have a positive amount',
          );
        }

        await itemRepo.delete({ vendorInvoiceId: invoice.id });
        await itemRepo.save(
          transactions.map((tx) =>
            itemRepo.create({
              vendorInvoiceId: invoice.id,
              transactionId: tx.id,
            }),
          ),
        );
        invoice.totalAmount = totalAmount.toFixed(2) as unknown as number;
      }

      await invoiceRepo.save(invoice);
    });

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.FINANCE,
        entityType: 'VendorInvoice',
        entityId: invoice.id,
        record: invoice.invoiceNumber,
        description: `Updated vendor invoice ${invoice.invoiceNumber}`,
      },
      activity,
    );

    return this.findOne(id);
  }

  /** PENDING → APPROVED: posts LEDGER_ONLY vendor ledger summary row. */
  async approve(id: string, activity?: ActivityActorContext) {
    const invoice = await this.findByIdOrFail(id);
    if (invoice.status === VendorInvoiceStatus.APPROVED) {
      return this.findOne(id);
    }
    if (invoice.status !== VendorInvoiceStatus.PENDING) {
      throw new BadRequestException(`Cannot approve ${invoice.status} invoice`);
    }
    if (!invoice.items?.length) {
      throw new BadRequestException(
        'Vendor invoice must have at least one linked transaction',
      );
    }

    const vendor = await this.ensureVendor(invoice.vendorId);

    await this.dataSource.transaction(async (manager) => {
      invoice.status = VendorInvoiceStatus.APPROVED;
      await manager.getRepository(VendorInvoice).save(invoice);
      await this.postInvoiceSummaryLedger(invoice, vendor, manager);
    });

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.FINANCE,
        entityType: 'VendorInvoice',
        entityId: invoice.id,
        record: invoice.invoiceNumber,
        description: `Approved vendor invoice ${invoice.invoiceNumber}`,
        metadata: { status: VendorInvoiceStatus.APPROVED },
      },
      activity,
    );

    return this.findOne(id);
  }

  async markPaid(id: string, activity?: ActivityActorContext) {
    const invoice = await this.findByIdOrFail(id);
    if (invoice.status === VendorInvoiceStatus.PAID) {
      return this.findOne(id);
    }
    if (invoice.status !== VendorInvoiceStatus.APPROVED) {
      throw new BadRequestException(
        'Only approved vendor invoices can be marked paid',
      );
    }

    invoice.status = VendorInvoiceStatus.PAID;
    await this.invoiceRepo.save(invoice);

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.FINANCE,
        entityType: 'VendorInvoice',
        entityId: invoice.id,
        record: invoice.invoiceNumber,
        description: `Marked vendor invoice ${invoice.invoiceNumber} as paid`,
        metadata: { status: VendorInvoiceStatus.PAID },
      },
      activity,
    );

    return this.findOne(id);
  }

  async cancel(id: string, activity?: ActivityActorContext) {
    const invoice = await this.findByIdOrFail(id);
    if (invoice.status === VendorInvoiceStatus.CANCELLED) {
      return this.findOne(id);
    }
    if (invoice.status === VendorInvoiceStatus.PAID) {
      throw new BadRequestException('Paid vendor invoices cannot be cancelled');
    }

    await this.dataSource.transaction(async (manager) => {
      invoice.status = VendorInvoiceStatus.CANCELLED;
      await manager.getRepository(VendorInvoice).save(invoice);
      await this.clearInvoiceSummaryLedger(invoice.id, manager);
    });

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.FINANCE,
        entityType: 'VendorInvoice',
        entityId: invoice.id,
        record: invoice.invoiceNumber,
        description: `Cancelled vendor invoice ${invoice.invoiceNumber}`,
        metadata: { status: VendorInvoiceStatus.CANCELLED },
      },
      activity,
    );

    return this.findOne(id);
  }

  async remove(id: string, activity?: ActivityActorContext) {
    const invoice = await this.findByIdOrFail(id);
    if (
      invoice.status !== VendorInvoiceStatus.PENDING &&
      invoice.status !== VendorInvoiceStatus.CANCELLED
    ) {
      throw new BadRequestException(
        'Only pending or cancelled vendor invoices can be deleted',
      );
    }

    const { invoiceNumber } = invoice;
    const proofImages = invoice.proofImages ?? [];

    await this.dataSource.transaction(async (manager) => {
      await this.clearInvoiceSummaryLedger(invoice.id, manager);
      await manager.getRepository(VendorInvoice).remove(invoice);
    });

    await this.deleteS3Keys(proofImages);

    await this.activitiesService.logAction(
      {
        action: ActivityAction.DELETE,
        module: ActivityModule.FINANCE,
        entityType: 'VendorInvoice',
        entityId: id,
        record: invoiceNumber,
        description: `Deleted vendor invoice ${invoiceNumber}`,
      },
      activity,
    );

    return { message: 'Vendor invoice deleted' };
  }

  async removeProofImage(
    id: string,
    dto: RemoveVendorInvoiceProofImageDto,
    activity?: ActivityActorContext,
  ) {
    const invoice = await this.findByIdOrFail(id);
    this.assertEditable(invoice);

    const key = dto.key.trim();
    const current = invoice.proofImages ?? [];
    if (!current.includes(key)) {
      throw new NotFoundException('Proof image not found');
    }

    await this.deleteS3Keys([key]);
    const next = current.filter((k) => k !== key);
    invoice.proofImages = next.length ? next : null;
    await this.invoiceRepo.save(invoice);

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.FINANCE,
        entityType: 'VendorInvoice',
        entityId: id,
        record: invoice.invoiceNumber,
        description: `Removed proof image from vendor invoice ${invoice.invoiceNumber}`,
        metadata: { key },
      },
      activity,
    );

    return this.findOne(id);
  }

  private async buildListSummary(query: VendorInvoiceListQueryDto) {
    const qb = this.invoiceRepo
      .createQueryBuilder('invoice')
      .leftJoin('invoice.vendor', 'vendor');

    if (query.vendorId) {
      qb.andWhere('invoice.vendorId = :vendorId', { vendorId: query.vendorId });
    }
    if (query.dateFrom) {
      qb.andWhere('invoice.invoiceDate >= :dateFrom', {
        dateFrom: query.dateFrom.slice(0, 10),
      });
    }
    if (query.dateTo) {
      qb.andWhere('invoice.invoiceDate <= :dateTo', {
        dateTo: query.dateTo.slice(0, 10),
      });
    }
    const search = query.search?.trim();
    if (search) {
      qb.andWhere(
        `(
          invoice.invoiceNumber ILIKE :search
          OR invoice.description ILIKE :search
          OR invoice.remarks ILIKE :search
          OR vendor.vendorName ILIKE :search
          OR vendor.ownerName ILIKE :search
          OR vendor.email ILIKE :search
        )`,
        { search: `%${search}%` },
      );
    }

    qb.select(
      `COALESCE(SUM(CASE WHEN invoice.status = :pending THEN 1 ELSE 0 END), 0)`,
      'pendingCount',
    )
      .addSelect(
        `COALESCE(SUM(CASE WHEN invoice.status = :approved THEN 1 ELSE 0 END), 0)`,
        'approvedCount',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN invoice.status = :paid THEN 1 ELSE 0 END), 0)`,
        'paidCount',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN invoice.status = :cancelled THEN 1 ELSE 0 END), 0)`,
        'cancelledCount',
      )
      .addSelect(`COUNT(invoice.id)`, 'totalCount')
      .addSelect(
        `COALESCE(SUM(CASE WHEN invoice.status != :cancelled THEN invoice.totalAmount ELSE 0 END), 0)`,
        'totalAmount',
      )
      .setParameter('pending', VendorInvoiceStatus.PENDING)
      .setParameter('approved', VendorInvoiceStatus.APPROVED)
      .setParameter('paid', VendorInvoiceStatus.PAID)
      .setParameter('cancelled', VendorInvoiceStatus.CANCELLED);

    const raw = await qb.getRawOne<Record<string, string>>();
    return {
      pendingCount: Number(raw?.pendingCount ?? 0),
      approvedCount: Number(raw?.approvedCount ?? 0),
      paidCount: Number(raw?.paidCount ?? 0),
      cancelledCount: Number(raw?.cancelledCount ?? 0),
      totalCount: Number(raw?.totalCount ?? 0),
      totalAmount: Number(raw?.totalAmount ?? 0),
    };
  }

  private async postInvoiceSummaryLedger(
    invoice: VendorInvoice,
    vendor: Vendor,
    manager: EntityManager,
  ) {
    const partyAcc = await this.resolveVendorPartyAccount(vendor, manager);
    const amount = Number(invoice.totalAmount);

    // docs/transaction.md §5 Step B.5 — LEDGER_ONLY summary, no extra COA liability
    await this.transactionsService.postEntry(
      {
        chartOfAccountId: partyAcc.id,
        referenceType: AccountTransactionReferenceType.VENDOR_INVOICE_SUMMARY,
        referenceId: invoice.id,
        transactionDate: invoice.invoiceDate,
        description: `Vendor Invoice ${invoice.invoiceNumber}`,
        creditAmount: amount,
        entryType: EntryType.LEDGER_ONLY,
        showInLedger: true,
        idempotent: true,
      },
      manager,
    );
  }

  private async clearInvoiceSummaryLedger(
    invoiceId: string,
    manager: EntityManager,
  ) {
    await this.transactionsService.deleteReferencedEntry(
      {
        referenceType: AccountTransactionReferenceType.VENDOR_INVOICE_SUMMARY,
        referenceId: invoiceId,
      },
      manager,
    );
  }

  private async resolveVendorPartyAccount(
    vendor: Vendor,
    manager?: EntityManager,
  ): Promise<ChartOfAccount> {
    const displayName = vendor.vendorName?.trim() || vendor.ownerName.trim();

    return this.chartOfAccountsService.syncLinkedLeafName(
      COA_PARENT_CODES.VENDOR_PAYABLES,
      displayName,
      displayName,
      ChartOfAccountKind.PARTY_PAYABLE,
      manager,
    );
  }

  private async resolveLinkableTransactions(
    transactionIds: string[],
    excludeInvoiceId?: string,
  ): Promise<Transaction[]> {
    const uniqueIds = [...new Set(transactionIds)];
    if (uniqueIds.length !== transactionIds.length) {
      throw new BadRequestException(
        'Duplicate transaction ids are not allowed',
      );
    }

    const rows = await this.transactionRepo.find({
      where: { id: In(uniqueIds) },
    });
    if (rows.length !== uniqueIds.length) {
      throw new NotFoundException('One or more transactions not found');
    }

    for (const tx of rows) {
      if (tx.entryType === EntryType.LEDGER_ONLY) {
        throw new BadRequestException(
          'LEDGER_ONLY transactions cannot be linked to a vendor invoice',
        );
      }
      const amount = this.transactionAmount(tx);
      if (amount <= 0) {
        throw new BadRequestException(
          `Transaction ${tx.id} has no positive amount to bill`,
        );
      }
    }

    const itemQb = this.itemRepo
      .createQueryBuilder('item')
      .innerJoin('item.invoice', 'invoice')
      .where('item.transactionId IN (:...ids)', { ids: uniqueIds })
      .andWhere('invoice.status != :cancelled', {
        cancelled: VendorInvoiceStatus.CANCELLED,
      });

    if (excludeInvoiceId) {
      itemQb.andWhere('invoice.id != :excludeInvoiceId', { excludeInvoiceId });
    }

    const conflict = await itemQb.getOne();
    if (conflict) {
      throw new BadRequestException(
        'One or more transactions are already linked to another active vendor invoice',
      );
    }

    return rows;
  }

  private sumTransactionAmounts(transactions: Transaction[]) {
    return transactions.reduce(
      (sum, tx) => sum + this.transactionAmount(tx),
      0,
    );
  }

  /** Prefer credit (payable increase); fall back to debit. */
  private transactionAmount(tx: Transaction) {
    const credit = Number(tx.creditAmount) || 0;
    if (credit > 0) return Math.round(credit * 100) / 100;
    const debit = Number(tx.debitAmount) || 0;
    return Math.round(debit * 100) / 100;
  }

  private async generateUniqueInvoiceNumber() {
    for (let attempt = 0; attempt < 5; attempt++) {
      const invoiceNumber = await nextSerialCode(
        this.invoiceRepo,
        VENDOR_INVOICE_PREFIX,
        'invoiceNumber',
        VOUCHER_CODE_PAD,
        attempt,
      );
      const existing = await this.invoiceRepo.findOne({
        where: { invoiceNumber },
      });
      if (!existing) return invoiceNumber;
    }
    throw new BadRequestException('Could not generate vendor invoice number');
  }

  private async ensureVendor(vendorId: string) {
    const vendor = await this.vendorRepo.findOne({ where: { id: vendorId } });
    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }
    if (vendor.status === VendorStatus.BLOCKED) {
      throw new BadRequestException('Vendor is blocked');
    }
    return vendor;
  }

  private async findByIdOrFail(id: string) {
    const invoice = await this.invoiceRepo.findOne({
      where: { id },
      relations: {
        vendor: true,
        createdByUser: true,
        items: { transaction: { chartOfAccount: true } },
      },
      order: { items: { createdAt: 'ASC' } },
    });
    if (!invoice) {
      throw new NotFoundException('Vendor invoice not found');
    }
    return invoice;
  }

  private assertEditable(invoice: VendorInvoice) {
    if (invoice.status !== VendorInvoiceStatus.PENDING) {
      throw new BadRequestException(
        'Only pending vendor invoices can be updated',
      );
    }
  }

  private toDateOnly(value: string | Date): Date {
    if (typeof value === 'string') {
      return value.slice(0, 10) as unknown as Date;
    }
    return value;
  }

  private nullableTrim(value?: string | null): string | null {
    if (value === undefined || value === null) return null;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : null;
  }

  private normalizeProofImages(value?: string[] | null): string[] | null {
    if (value === undefined || value === null) return null;
    const cleaned = value.map((v) => v.trim()).filter(Boolean);
    return cleaned.length ? cleaned : null;
  }

  private async deleteS3Keys(keys: string[]) {
    for (const key of keys) {
      try {
        await this.s3Service.deleteObject(key);
      } catch {
        // best-effort cleanup
      }
    }
  }

  private roundMoney(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private toListResponse(invoice: VendorInvoice) {
    const proofImages = invoice.proofImages ?? [];
    return {
      id: invoice.id,
      vendorId: invoice.vendorId,
      invoiceNumber: invoice.invoiceNumber,
      description: invoice.description ?? null,
      invoiceDate: invoice.invoiceDate,
      totalAmount: Number(invoice.totalAmount).toFixed(2),
      remarks: invoice.remarks ?? null,
      proofImages,
      proofImageUrls: proofImages.map((key) =>
        this.s3Service.getObjectUrl(key),
      ),
      status: invoice.status,
      createdBy: invoice.createdBy,
      createdByUser: invoice.createdByUser
        ? {
            id: invoice.createdByUser.id,
            name: invoice.createdByUser.name,
            email: invoice.createdByUser.email,
          }
        : null,
      vendor: invoice.vendor
        ? {
            id: invoice.vendor.id,
            vendorName: invoice.vendor.vendorName ?? null,
            ownerName: invoice.vendor.ownerName,
            email: invoice.vendor.email ?? null,
          }
        : null,
      createdAt: invoice.createdAt,
      updatedAt: invoice.updatedAt,
    };
  }

  private async buildDetailResponse(invoice: VendorInvoice) {
    const vehicleByTxId = await this.resolveVehicleRegByTransaction(
      invoice.items ?? [],
    );
    return this.toDetailResponse(invoice, vehicleByTxId);
  }

  private async resolveVehicleRegByTransaction(
    items: VendorInvoiceItem[],
  ): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    const txs = items
      .map((item) => item.transaction)
      .filter((tx): tx is Transaction => Boolean(tx));
    if (!txs.length) return result;

    const pumpIds = [
      ...new Set(
        txs
          .filter(
            (tx) =>
              tx.referenceType ===
                AccountTransactionReferenceType.TRIP_PUMP_EXPENSE &&
              tx.referenceId,
          )
          .map((tx) => tx.referenceId as string),
      ),
    ];

    const expenses = pumpIds.length
      ? await this.pumpExpenseRepo.find({
          where: { id: In(pumpIds) },
          relations: { trip: { vehicle: true } },
        })
      : [];
    const regByExpenseId = new Map(
      expenses.map((expense) => [
        expense.id,
        expense.trip?.vehicle?.regNo?.trim() || '',
      ]),
    );

    const missingCodes = new Set<string>();
    for (const tx of txs) {
      const fromExpense = tx.referenceId
        ? regByExpenseId.get(tx.referenceId)
        : '';
      if (fromExpense) {
        result.set(tx.id, fromExpense);
        continue;
      }
      const code = extractTripCode(tx.description);
      if (code) missingCodes.add(code);
    }

    if (missingCodes.size) {
      const trips = await this.tripRepo.find({
        where: { tripCode: In([...missingCodes]) },
        relations: { vehicle: true },
      });
      const regByTripCode = new Map(
        trips.map((trip) => [
          trip.tripCode.toUpperCase(),
          trip.vehicle?.regNo?.trim() || '',
        ]),
      );
      for (const tx of txs) {
        if (result.has(tx.id)) continue;
        const code = extractTripCode(tx.description);
        const regNo = code ? regByTripCode.get(code) : '';
        if (regNo) result.set(tx.id, regNo);
      }
    }

    return result;
  }

  private toDetailResponse(
    invoice: VendorInvoice,
    vehicleByTxId: Map<string, string> = new Map(),
  ) {
    return {
      ...this.toListResponse(invoice),
      items: (invoice.items ?? []).map((item) => ({
        id: item.id,
        transactionId: item.transactionId,
        transaction: item.transaction
          ? {
              id: item.transaction.id,
              referenceType: item.transaction.referenceType,
              referenceId: item.transaction.referenceId,
              transactionDate: item.transaction.transactionDate,
              description: formatVendorInvoiceLineDescription(
                item.transaction.description,
                item.transaction.creditAmount ?? item.transaction.debitAmount,
              ),
              vehicleRegNo: vehicleByTxId.get(item.transaction.id) || null,
              debitAmount:
                item.transaction.debitAmount == null
                  ? null
                  : Number(item.transaction.debitAmount).toFixed(2),
              creditAmount:
                item.transaction.creditAmount == null
                  ? null
                  : Number(item.transaction.creditAmount).toFixed(2),
              entryType: item.transaction.entryType,
              showInLedger: item.transaction.showInLedger,
              chartOfAccount: item.transaction.chartOfAccount
                ? {
                    id: item.transaction.chartOfAccount.id,
                    code: item.transaction.chartOfAccount.code,
                    name: item.transaction.chartOfAccount.name,
                  }
                : null,
            }
          : null,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })),
    };
  }
}
