import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, Repository } from 'typeorm';
import {
  ChangeVendorStatusDto,
  CreateVendorBankDto,
  CreateVendorContactDto,
  CreateVendorDto,
  CreateVendorLocationDto,
  UpdateVendorBankDto,
  UpdateVendorContactDto,
  UpdateVendorDto,
  UpdateVendorLocationDto,
  VendorListQueryDto,
} from '../auth/dto/vendor.dto';
import { ActivityActorContext } from '../common/activity/activity-context';
import { COA_PARENT_CODES } from '../database/chart-of-accounts/constants/coa-parent-codes';
import {
  ActivityAction,
  ActivityModule,
} from '../database/entities/activity.entity';
import { ChartOfAccountKind } from '../database/entities/chart-of-account.entity';
import { City } from '../database/entities/city.entity';
import { State } from '../database/entities/state.entity';
import {
  Vendor,
  VendorBank,
  VendorCategory,
  VendorContact,
  VendorLocation,
  VendorStatus,
} from '../database/entities/vendor/vendor.entity';
import { ActivitiesService } from './activities.service';
import { ChartOfAccountsService } from './chart-of-accounts.service';

@Injectable()
export class VendorsService {
  constructor(
    @InjectRepository(Vendor)
    private readonly vendorRepo: Repository<Vendor>,
    @InjectRepository(VendorCategory)
    private readonly categoryRepo: Repository<VendorCategory>,
    @InjectRepository(VendorContact)
    private readonly contactRepo: Repository<VendorContact>,
    @InjectRepository(VendorBank)
    private readonly bankRepo: Repository<VendorBank>,
    @InjectRepository(VendorLocation)
    private readonly locationRepo: Repository<VendorLocation>,
    @InjectRepository(State)
    private readonly stateRepo: Repository<State>,
    @InjectRepository(City)
    private readonly cityRepo: Repository<City>,
    private readonly dataSource: DataSource,
    private readonly chartOfAccountsService: ChartOfAccountsService,
    private readonly activitiesService: ActivitiesService,
  ) {}

  async create(
    dto: CreateVendorDto,
    activity?: ActivityActorContext,
  ): Promise<Vendor> {
    await this.ensureCategory(dto.vendorCategoryId);
    const email = this.normalizeEmail(dto.email);
    if (email) {
      await this.ensureUniqueEmail(email);
    }
    const locations = this.normalizeCreateLocations(dto);
    for (const location of locations) {
      await this.validateStateAndCity(location.stateId, location.cityId);
    }

    const ownerName = dto.ownerName.trim();
    const vendorName = dto.vendorName?.trim() || null;
    const displayName = this.getDisplayName(ownerName, vendorName);

    const savedId = await this.dataSource.transaction(async (manager) => {
      const vendor = await manager.save(
        manager.create(Vendor, {
          vendorCategoryId: dto.vendorCategoryId,
          joiningDate: dto.joiningDate ? new Date(dto.joiningDate) : null,
          ownerName,
          vendorName,
          email,
          phone: dto.phone ?? null,
          altPhone: dto.altPhone ?? null,
          taxStatus: dto.taxStatus,
          status: dto.status ?? VendorStatus.PENDING,
        }),
      );

      await manager.save(
        locations.map((location) =>
          manager.create(VendorLocation, {
            vendorId: vendor.id,
            address: this.nullableTrim(location.address),
            stateId: location.stateId,
            cityId: location.cityId,
            zipCode: this.nullableTrim(location.zipCode),
            lat: this.nullableTrim(location.lat),
            lng: this.nullableTrim(location.lng),
          }),
        ),
      );

      await this.chartOfAccountsService.createLinkedLeaf(
        {
          parentCode: COA_PARENT_CODES.VENDOR_PAYABLES,
          name: displayName,
          userId: null,
          accountKind: ChartOfAccountKind.PARTY_PAYABLE,
        },
        manager,
      );

      return vendor.id;
    });

    const vendor = await this.findByIdOrFail(savedId);

    await this.activitiesService.logAction(
      {
        action: ActivityAction.CREATE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'Vendor',
        entityId: vendor.id,
        record: displayName,
        description: `Created vendor ${displayName}`,
        metadata: {
          vendorCategoryId: vendor.vendorCategoryId,
          status: vendor.status,
          taxStatus: vendor.taxStatus,
        },
      },
      activity,
    );

    return this.serializeVendor(vendor);
  }

  async findAll(query: VendorListQueryDto) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 10));
    const skip = (page - 1) * limit;

    const qb = this.vendorRepo
      .createQueryBuilder('vendor')
      .leftJoinAndSelect('vendor.vendorCategory', 'vendorCategory')
      .leftJoinAndSelect('vendor.locations', 'location')
      .leftJoinAndSelect('location.state', 'state')
      .leftJoinAndSelect('location.city', 'city')
      .orderBy('vendor.createdAt', 'DESC')
      .addOrderBy('location.createdAt', 'ASC')
      .addOrderBy('location.id', 'ASC')
      .skip(skip)
      .take(limit);

    if (query.status) {
      qb.andWhere('vendor.status = :status', { status: query.status });
    }
    if (query.taxStatus) {
      qb.andWhere('vendor.taxStatus = :taxStatus', {
        taxStatus: query.taxStatus,
      });
    }
    if (query.vendorCategoryId) {
      qb.andWhere('vendor.vendorCategoryId = :vendorCategoryId', {
        vendorCategoryId: query.vendorCategoryId,
      });
    }
    if (query.stateId !== undefined) {
      qb.andWhere(
        `EXISTS (
          SELECT 1 FROM vendor_locations vl
          WHERE vl."vendorId" = vendor.id AND vl."stateId" = :stateId
        )`,
        { stateId: query.stateId },
      );
    }
    if (query.cityId !== undefined) {
      qb.andWhere(
        `EXISTS (
          SELECT 1 FROM vendor_locations vl
          WHERE vl."vendorId" = vendor.id AND vl."cityId" = :cityId
        )`,
        { cityId: query.cityId },
      );
    }

    const search = query.search?.trim();
    if (search) {
      qb.andWhere(
        new Brackets((where) => {
          where
            .where('vendor.ownerName ILIKE :search', { search: `%${search}%` })
            .orWhere('vendor.vendorName ILIKE :search', {
              search: `%${search}%`,
            })
            .orWhere('vendor.email ILIKE :search', { search: `%${search}%` })
            .orWhere('vendor.phone ILIKE :search', { search: `%${search}%` });
        }),
      );
    }

    const [rows, total] = await qb.getManyAndCount();

    return {
      data: rows.map((vendor) => this.serializeVendor(vendor)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(id: string): Promise<Vendor> {
    return this.serializeVendor(await this.findByIdOrFail(id, true));
  }

  /**
   * Lightweight vendor dropdown (trip expenses).
   * Filter by category first, then pick vendor.
   */
  async listUtility(opts: {
    vendorCategoryId?: string;
    search?: string;
    status?: VendorStatus;
  }) {
    const qb = this.vendorRepo
      .createQueryBuilder('vendor')
      .leftJoin('vendor.vendorCategory', 'category')
      .leftJoin('vendor.locations', 'location')
      .leftJoin('location.city', 'city')
      .select([
        'vendor.id',
        'vendor.ownerName',
        'vendor.vendorName',
        'vendor.status',
        'vendor.vendorCategoryId',
        'category.id',
        'category.name',
        'category.slug',
        'location.id',
        'location.cityId',
        'location.createdAt',
        'city.id',
        'city.name',
      ])
      .addOrderBy('location.createdAt', 'ASC')
      .addOrderBy('location.id', 'ASC')
      .orderBy('vendor.vendorName', 'ASC')
      .addOrderBy('vendor.ownerName', 'ASC');

    if (opts.vendorCategoryId) {
      qb.andWhere('vendor.vendorCategoryId = :vendorCategoryId', {
        vendorCategoryId: opts.vendorCategoryId,
      });
    }

    qb.andWhere('vendor.status = :status', {
      status: opts.status ?? VendorStatus.ACTIVE,
    });

    const search = opts.search?.trim();
    if (search) {
      qb.andWhere(
        `(
          vendor.ownerName ILIKE :search
          OR vendor.vendorName ILIKE :search
          OR vendor.phone ILIKE :search
          OR vendor.email ILIKE :search
        )`,
        { search: `%${search}%` },
      );
    }

    const rows = await qb.getMany();
    return {
      data: rows.map((v) => {
        const primary = this.primaryLocation(v);
        return {
          id: v.id,
          label: this.getDisplayName(v.ownerName, v.vendorName),
          ownerName: v.ownerName,
          vendorName: v.vendorName ?? null,
          status: v.status,
          vendorCategoryId: v.vendorCategoryId,
          vendorCategory: v.vendorCategory
            ? {
                id: v.vendorCategory.id,
                name: v.vendorCategory.name,
                slug: v.vendorCategory.slug,
              }
            : null,
          cityId: primary?.cityId ?? null,
          cityName: primary?.city?.name ?? null,
          city: primary?.city
            ? {
                id: Number(primary.city.id),
                name: primary.city.name,
              }
            : null,
          locations: (v.locations ?? []).map((location) => ({
            id: location.id,
            cityId: location.cityId,
            cityName: location.city?.name ?? null,
          })),
        };
      }),
    };
  }

  async update(
    id: string,
    dto: UpdateVendorDto,
    activity?: ActivityActorContext,
  ): Promise<Vendor> {
    const vendor = await this.vendorRepo.findOne({ where: { id } });
    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }
    const previousDisplayName = this.getDisplayName(
      vendor.ownerName,
      vendor.vendorName,
    );

    if (dto.vendorCategoryId !== undefined) {
      await this.ensureCategory(dto.vendorCategoryId);
      vendor.vendorCategoryId = dto.vendorCategoryId;
      // Drop loaded relation so TypeORM save() does not overwrite the FK
      Reflect.deleteProperty(vendor, 'vendorCategory');
    }

    if (dto.email !== undefined) {
      const email = this.normalizeEmail(dto.email);
      if (email && email !== vendor.email) {
        await this.ensureUniqueEmail(email, id);
      }
      vendor.email = email;
    }

    if (dto.joiningDate !== undefined) {
      vendor.joiningDate = dto.joiningDate ? new Date(dto.joiningDate) : null;
    }
    if (dto.ownerName !== undefined) vendor.ownerName = dto.ownerName.trim();
    if (dto.vendorName !== undefined) {
      vendor.vendorName = dto.vendorName?.trim() || null;
    }
    if (dto.phone !== undefined) vendor.phone = dto.phone;
    if (dto.altPhone !== undefined) vendor.altPhone = dto.altPhone;
    if (dto.taxStatus !== undefined) vendor.taxStatus = dto.taxStatus;

    await this.dataSource.transaction(async (manager) => {
      await manager.save(vendor);
      if (dto.locations) {
        await this.syncLocations(manager, id, dto.locations);
      } else if (
        dto.address !== undefined ||
        dto.stateId !== undefined ||
        dto.cityId !== undefined ||
        dto.zipCode !== undefined ||
        dto.lat !== undefined ||
        dto.lng !== undefined
      ) {
        await this.updatePrimaryLocation(manager, id, dto);
      }
    });

    const nextDisplayName = this.getDisplayName(
      vendor.ownerName,
      vendor.vendorName,
    );

    // Keep Vendor Payables leaf in sync (create if legacy vendor had none)
    await this.chartOfAccountsService.syncLinkedLeafName(
      COA_PARENT_CODES.VENDOR_PAYABLES,
      previousDisplayName,
      nextDisplayName,
      ChartOfAccountKind.PARTY_PAYABLE,
    );

    const updated = await this.findByIdOrFail(id);

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'Vendor',
        entityId: updated.id,
        record: nextDisplayName,
        description: `Updated vendor ${nextDisplayName}`,
        metadata: {
          previousName: previousDisplayName,
          vendorCategoryId: updated.vendorCategoryId,
          status: updated.status,
        },
      },
      activity,
    );

    return this.serializeVendor(updated);
  }

  async changeStatus(
    id: string,
    dto: ChangeVendorStatusDto,
    activity?: ActivityActorContext,
  ): Promise<Vendor> {
    const vendor = await this.vendorRepo.findOne({ where: { id } });
    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }
    const previousStatus = vendor.status;
    vendor.status = dto.status;
    await this.vendorRepo.save(vendor);
    const updated = await this.findByIdOrFail(id);
    const displayName = this.getDisplayName(
      updated.ownerName,
      updated.vendorName,
    );

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'Vendor',
        entityId: updated.id,
        record: displayName,
        description: `Changed vendor ${displayName} status to ${updated.status}`,
        metadata: {
          previousStatus,
          status: updated.status,
        },
      },
      activity,
    );

    return this.serializeVendor(updated);
  }

  // ── Locations ─────────────────────────────────────────────

  async listLocations(vendorId: string) {
    await this.ensureVendorExists(vendorId);
    return this.locationRepo.find({
      where: { vendorId },
      relations: { state: true, city: true },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  async findLocation(vendorId: string, locationId: string) {
    return this.findLocationOrFail(vendorId, locationId);
  }

  async createLocation(
    vendorId: string,
    dto: CreateVendorLocationDto,
    activity?: ActivityActorContext,
  ) {
    await this.ensureVendorExists(vendorId);
    await this.validateStateAndCity(dto.stateId, dto.cityId);

    const location = await this.locationRepo.save(
      this.locationRepo.create({
        vendorId,
        address: this.nullableTrim(dto.address),
        stateId: dto.stateId,
        cityId: dto.cityId,
        zipCode: this.nullableTrim(dto.zipCode),
        lat: this.nullableTrim(dto.lat),
        lng: this.nullableTrim(dto.lng),
      }),
    );

    const saved = await this.findLocationOrFail(vendorId, location.id);

    await this.activitiesService.logAction(
      {
        action: ActivityAction.CREATE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'VendorLocation',
        entityId: saved.id,
        record: saved.address || saved.city?.name || saved.id,
        description: `Created vendor location ${saved.city?.name || saved.id}`,
        metadata: { vendorId },
      },
      activity,
    );

    return saved;
  }

  async updateLocation(
    vendorId: string,
    locationId: string,
    dto: UpdateVendorLocationDto,
    activity?: ActivityActorContext,
  ) {
    const location = await this.findLocationOrFail(vendorId, locationId);
    const nextStateId =
      dto.stateId !== undefined ? dto.stateId : location.stateId;
    const nextCityId = dto.cityId !== undefined ? dto.cityId : location.cityId;
    await this.validateStateAndCity(nextStateId, nextCityId);

    if (dto.address !== undefined) {
      location.address = this.nullableTrim(dto.address);
    }
    if (dto.stateId !== undefined) location.stateId = dto.stateId;
    if (dto.cityId !== undefined) location.cityId = dto.cityId;
    if (dto.zipCode !== undefined) {
      location.zipCode = this.nullableTrim(dto.zipCode);
    }
    if (dto.lat !== undefined) location.lat = this.nullableTrim(dto.lat);
    if (dto.lng !== undefined) location.lng = this.nullableTrim(dto.lng);
    Reflect.deleteProperty(location, 'state');
    Reflect.deleteProperty(location, 'city');

    await this.locationRepo.save(location);
    const saved = await this.findLocationOrFail(vendorId, locationId);

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'VendorLocation',
        entityId: saved.id,
        record: saved.address || saved.city?.name || saved.id,
        description: `Updated vendor location ${saved.city?.name || saved.id}`,
        metadata: { vendorId },
      },
      activity,
    );

    return saved;
  }

  async removeLocation(
    vendorId: string,
    locationId: string,
    activity?: ActivityActorContext,
  ) {
    const location = await this.findLocationOrFail(vendorId, locationId);
    const count = await this.locationRepo.count({ where: { vendorId } });
    if (count <= 1) {
      throw new BadRequestException('Vendor must keep at least one location');
    }
    const usedOnExpense = await this.dataSource.query<
      Array<{ '?column?': number }>
    >(
      `SELECT 1 FROM "trip_pump_expenses" WHERE "vendorLocationId" = $1 LIMIT 1`,
      [locationId],
    );
    if (usedOnExpense.length) {
      throw new BadRequestException(
        'Cannot delete a location that is used on trip expenses',
      );
    }
    const usedOnRate = await this.dataSource.query<
      Array<{ '?column?': number }>
    >(
      `SELECT 1 FROM "vendor_rates" WHERE "locationId" = $1 LIMIT 1`,
      [locationId],
    );
    if (usedOnRate.length) {
      throw new BadRequestException(
        'Cannot delete a location that is used on vendor rates',
      );
    }
    await this.locationRepo.delete({ id: locationId, vendorId });

    await this.activitiesService.logAction(
      {
        action: ActivityAction.DELETE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'VendorLocation',
        entityId: locationId,
        record: location.address || location.city?.name || locationId,
        description: `Deleted vendor location ${location.city?.name || locationId}`,
        metadata: { vendorId },
      },
      activity,
    );

    return { message: 'Vendor location deleted' };
  }

  // ── Contacts ──────────────────────────────────────────────

  async listContacts(vendorId: string) {
    await this.ensureVendorExists(vendorId);
    return this.contactRepo.find({
      where: { vendorId },
      order: { createdAt: 'DESC' },
    });
  }

  async findContact(vendorId: string, contactId: string) {
    return this.findContactOrFail(vendorId, contactId);
  }

  async createContact(
    vendorId: string,
    dto: CreateVendorContactDto,
    activity?: ActivityActorContext,
  ) {
    await this.ensureVendorExists(vendorId);
    const email = this.normalizeEmail(dto.email);
    if (email) {
      await this.ensureUniqueContactEmail(vendorId, email);
    }

    const contact = await this.contactRepo.save(
      this.contactRepo.create({
        vendorId,
        name: dto.name.trim(),
        designation: dto.designation.trim(),
        address: dto.address?.trim() || null,
        email,
        phone: dto.phone.trim(),
      }),
    );

    await this.activitiesService.logAction(
      {
        action: ActivityAction.CREATE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'VendorContact',
        entityId: contact.id,
        record: contact.name,
        description: `Created vendor contact ${contact.name}`,
        metadata: { vendorId },
      },
      activity,
    );

    return contact;
  }

  async updateContact(
    vendorId: string,
    contactId: string,
    dto: UpdateVendorContactDto,
    activity?: ActivityActorContext,
  ) {
    const contact = await this.findContactOrFail(vendorId, contactId);

    if (dto.email !== undefined) {
      const email = this.normalizeEmail(dto.email);
      if (email && email !== contact.email) {
        await this.ensureUniqueContactEmail(vendorId, email, contactId);
      }
      contact.email = email;
    }
    if (dto.name !== undefined) contact.name = dto.name.trim();
    if (dto.designation !== undefined) {
      contact.designation = dto.designation.trim();
    }
    if (dto.address !== undefined) {
      contact.address = dto.address?.trim() || null;
    }
    if (dto.phone !== undefined) contact.phone = dto.phone.trim();

    const saved = await this.contactRepo.save(contact);

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'VendorContact',
        entityId: saved.id,
        record: saved.name,
        description: `Updated vendor contact ${saved.name}`,
        metadata: { vendorId },
      },
      activity,
    );

    return saved;
  }

  async removeContact(
    vendorId: string,
    contactId: string,
    activity?: ActivityActorContext,
  ) {
    const contact = await this.findContactOrFail(vendorId, contactId);
    await this.contactRepo.delete({ id: contactId, vendorId });

    await this.activitiesService.logAction(
      {
        action: ActivityAction.DELETE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'VendorContact',
        entityId: contactId,
        record: contact.name,
        description: `Deleted vendor contact ${contact.name}`,
        metadata: { vendorId },
      },
      activity,
    );

    return { message: 'Vendor contact deleted' };
  }

  // ── Banks ─────────────────────────────────────────────────

  async listBanks(vendorId: string) {
    await this.ensureVendorExists(vendorId);
    return this.bankRepo.find({
      where: { vendorId },
      order: { createdAt: 'DESC' },
    });
  }

  async findBank(vendorId: string, bankId: string) {
    return this.findBankOrFail(vendorId, bankId);
  }

  async createBank(
    vendorId: string,
    dto: CreateVendorBankDto,
    activity?: ActivityActorContext,
  ) {
    await this.ensureVendorExists(vendorId);

    const bank = await this.bankRepo.save(
      this.bankRepo.create({
        vendorId,
        bankName: this.nullableTrim(dto.bankName),
        accountHolderName: this.nullableTrim(dto.accountHolderName),
        bankAccountNumber: this.nullableTrim(dto.bankAccountNumber),
        bankIbanNumber: this.nullableTrim(dto.bankIbanNumber),
        bankSwiftCode: this.nullableTrim(dto.bankSwiftCode),
        bankRoutingNumber: this.nullableTrim(dto.bankRoutingNumber),
      }),
    );

    await this.activitiesService.logAction(
      {
        action: ActivityAction.CREATE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'VendorBank',
        entityId: bank.id,
        record: bank.bankName || bank.bankAccountNumber || bank.id,
        description: `Created vendor bank ${bank.bankName || bank.bankAccountNumber || bank.id}`,
        metadata: { vendorId },
      },
      activity,
    );

    return bank;
  }

  async updateBank(
    vendorId: string,
    bankId: string,
    dto: UpdateVendorBankDto,
    activity?: ActivityActorContext,
  ) {
    const bank = await this.findBankOrFail(vendorId, bankId);

    if (dto.bankName !== undefined) {
      bank.bankName = this.nullableTrim(dto.bankName);
    }
    if (dto.accountHolderName !== undefined) {
      bank.accountHolderName = this.nullableTrim(dto.accountHolderName);
    }
    if (dto.bankAccountNumber !== undefined) {
      bank.bankAccountNumber = this.nullableTrim(dto.bankAccountNumber);
    }
    if (dto.bankIbanNumber !== undefined) {
      bank.bankIbanNumber = this.nullableTrim(dto.bankIbanNumber);
    }
    if (dto.bankSwiftCode !== undefined) {
      bank.bankSwiftCode = this.nullableTrim(dto.bankSwiftCode);
    }
    if (dto.bankRoutingNumber !== undefined) {
      bank.bankRoutingNumber = this.nullableTrim(dto.bankRoutingNumber);
    }

    const saved = await this.bankRepo.save(bank);

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'VendorBank',
        entityId: saved.id,
        record: saved.bankName || saved.bankAccountNumber || saved.id,
        description: `Updated vendor bank ${saved.bankName || saved.bankAccountNumber || saved.id}`,
        metadata: { vendorId },
      },
      activity,
    );

    return saved;
  }

  async removeBank(
    vendorId: string,
    bankId: string,
    activity?: ActivityActorContext,
  ) {
    const bank = await this.findBankOrFail(vendorId, bankId);
    await this.bankRepo.delete({ id: bankId, vendorId });

    await this.activitiesService.logAction(
      {
        action: ActivityAction.DELETE,
        module: ActivityModule.MARKETPLACE,
        entityType: 'VendorBank',
        entityId: bankId,
        record: bank.bankName || bank.bankAccountNumber || bankId,
        description: `Deleted vendor bank ${bank.bankName || bank.bankAccountNumber || bankId}`,
        metadata: { vendorId },
      },
      activity,
    );

    return { message: 'Vendor bank deleted' };
  }

  private async findByIdOrFail(
    id: string,
    withDetails = false,
  ): Promise<Vendor> {
    const vendor = await this.vendorRepo.findOne({
      where: { id },
      relations: {
        vendorCategory: true,
        locations: { state: true, city: true },
        ...(withDetails ? { contacts: true, banks: true } : {}),
      },
      order: {
        locations: { createdAt: 'ASC', id: 'ASC' },
        ...(withDetails
          ? {
              contacts: { createdAt: 'DESC' },
              banks: { createdAt: 'DESC' },
            }
          : {}),
      },
    });
    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }
    return vendor;
  }

  private async ensureVendorExists(vendorId: string): Promise<void> {
    const exists = await this.vendorRepo.exist({ where: { id: vendorId } });
    if (!exists) {
      throw new NotFoundException('Vendor not found');
    }
  }

  private async ensureCategory(categoryId: string): Promise<void> {
    const category = await this.categoryRepo.findOne({
      where: { id: categoryId },
    });
    if (!category) {
      throw new NotFoundException('Vendor category not found');
    }
  }

  private getDisplayName(
    ownerName: string,
    vendorName?: string | null,
  ): string {
    const trimmedVendor = vendorName?.trim();
    return trimmedVendor || ownerName;
  }

  private normalizeEmail(email?: string | null): string | null {
    if (email === undefined || email === null || email.trim() === '') {
      return null;
    }
    return email.toLowerCase().trim();
  }

  private nullableTrim(value?: string | null): string | null {
    if (value === undefined || value === null) return null;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : null;
  }

  private async ensureUniqueEmail(
    email: string,
    excludeId?: string,
  ): Promise<void> {
    const existing = await this.vendorRepo.findOne({
      where: { email: email.toLowerCase().trim() },
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException('Vendor email already exists');
    }
  }

  private async ensureUniqueContactEmail(
    vendorId: string,
    email: string,
    excludeId?: string,
  ): Promise<void> {
    const existing = await this.contactRepo.findOne({
      where: { vendorId, email },
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        'Contact email already exists for this vendor',
      );
    }
  }

  private async findContactOrFail(vendorId: string, contactId: string) {
    const contact = await this.contactRepo.findOne({
      where: { id: contactId, vendorId },
    });
    if (!contact) {
      throw new NotFoundException('Vendor contact not found');
    }
    return contact;
  }

  private async findBankOrFail(vendorId: string, bankId: string) {
    const bank = await this.bankRepo.findOne({
      where: { id: bankId, vendorId },
    });
    if (!bank) {
      throw new NotFoundException('Vendor bank not found');
    }
    return bank;
  }

  private async findLocationOrFail(vendorId: string, locationId: string) {
    const location = await this.locationRepo.findOne({
      where: { id: locationId, vendorId },
      relations: { state: true, city: true },
    });
    if (!location) {
      throw new NotFoundException('Vendor location not found');
    }
    return location;
  }

  private sortLocations(locations: VendorLocation[]): VendorLocation[] {
    return [...locations].sort((a, b) => {
      const byTime = a.createdAt.getTime() - b.createdAt.getTime();
      return byTime !== 0 ? byTime : a.id.localeCompare(b.id);
    });
  }

  private primaryLocation(vendor: Vendor): VendorLocation | undefined {
    return this.sortLocations(vendor.locations ?? [])[0];
  }

  private serializeVendor(vendor: Vendor): Vendor {
    const locations = this.sortLocations(vendor.locations ?? []);
    const primary = locations[0];
    return Object.assign(vendor, {
      locations,
      address: primary?.address ?? null,
      stateId: primary?.stateId ?? null,
      cityId: primary?.cityId ?? null,
      zipCode: primary?.zipCode ?? null,
      lat: primary?.lat ?? null,
      lng: primary?.lng ?? null,
      state: primary?.state,
      city: primary?.city,
    });
  }

  private normalizeCreateLocations(
    dto: CreateVendorDto,
  ): CreateVendorLocationDto[] {
    if (dto.locations?.length) return dto.locations;
    if (dto.stateId == null || dto.cityId == null) {
      throw new BadRequestException('At least one vendor location is required');
    }
    return [
      {
        address: dto.address ?? null,
        stateId: dto.stateId,
        cityId: dto.cityId,
        zipCode: dto.zipCode ?? null,
        lat: dto.lat ?? null,
        lng: dto.lng ?? null,
      },
    ];
  }

  private async syncLocations(
    manager: EntityManager,
    vendorId: string,
    locations: CreateVendorLocationDto[],
  ): Promise<void> {
    if (!locations.length) {
      throw new BadRequestException('At least one vendor location is required');
    }

    const existing = await manager.find(VendorLocation, {
      where: { vendorId },
    });
    const keepIds = new Set<string>();

    for (const dto of locations) {
      await this.validateStateAndCity(dto.stateId, dto.cityId);
      if (dto.id) {
        const current = existing.find((row) => row.id === dto.id);
        if (!current) {
          throw new NotFoundException('Vendor location not found');
        }
        current.address = this.nullableTrim(dto.address);
        current.stateId = dto.stateId;
        current.cityId = dto.cityId;
        current.zipCode = this.nullableTrim(dto.zipCode);
        current.lat = this.nullableTrim(dto.lat);
        current.lng = this.nullableTrim(dto.lng);
        await manager.save(current);
        keepIds.add(current.id);
      } else {
        const created = await manager.save(
          manager.create(VendorLocation, {
            vendorId,
            address: this.nullableTrim(dto.address),
            stateId: dto.stateId,
            cityId: dto.cityId,
            zipCode: this.nullableTrim(dto.zipCode),
            lat: this.nullableTrim(dto.lat),
            lng: this.nullableTrim(dto.lng),
          }),
        );
        keepIds.add(created.id);
      }
    }

    const removeIds = existing
      .filter((row) => !keepIds.has(row.id))
      .map((row) => row.id);
    if (removeIds.length) {
      const usedOnExpense = await manager.query(
        `SELECT 1 FROM "trip_pump_expenses" WHERE "vendorLocationId" = ANY($1) LIMIT 1`,
        [removeIds],
      );
      if (usedOnExpense.length) {
        throw new BadRequestException(
          'Cannot remove a location that is used on trip expenses',
        );
      }
      const usedOnRate = await manager.query(
        `SELECT 1 FROM "vendor_rates" WHERE "locationId" = ANY($1) LIMIT 1`,
        [removeIds],
      );
      if (usedOnRate.length) {
        throw new BadRequestException(
          'Cannot remove a location that is used on vendor rates',
        );
      }
      await manager.delete(VendorLocation, removeIds);
    }
  }

  private async updatePrimaryLocation(
    manager: EntityManager,
    vendorId: string,
    dto: UpdateVendorDto,
  ): Promise<void> {
    const locations = await manager.find(VendorLocation, {
      where: { vendorId },
      order: { createdAt: 'ASC' },
    });
    const primary = locations[0];
    if (!primary) {
      throw new BadRequestException('Vendor has no location to update');
    }

    const nextStateId =
      dto.stateId !== undefined ? dto.stateId : primary.stateId;
    const nextCityId = dto.cityId !== undefined ? dto.cityId : primary.cityId;
    await this.validateStateAndCity(nextStateId, nextCityId);

    if (dto.address !== undefined) {
      primary.address = this.nullableTrim(dto.address);
    }
    if (dto.stateId !== undefined) primary.stateId = dto.stateId;
    if (dto.cityId !== undefined) primary.cityId = dto.cityId;
    if (dto.zipCode !== undefined) {
      primary.zipCode = this.nullableTrim(dto.zipCode);
    }
    if (dto.lat !== undefined) primary.lat = this.nullableTrim(dto.lat);
    if (dto.lng !== undefined) primary.lng = this.nullableTrim(dto.lng);
    await manager.save(primary);
  }

  private async validateStateAndCity(
    stateId: number,
    cityId: number,
  ): Promise<void> {
    const state = await this.stateRepo.findOne({
      where: { id: stateId as unknown as string },
    });
    if (!state) {
      throw new NotFoundException('State not found');
    }

    const city = await this.cityRepo.findOne({
      where: { id: cityId as unknown as string },
    });
    if (!city) {
      throw new NotFoundException('City not found');
    }
    if (Number(city.stateId) !== Number(stateId)) {
      throw new BadRequestException(
        'City does not belong to the selected state',
      );
    }
  }
}
