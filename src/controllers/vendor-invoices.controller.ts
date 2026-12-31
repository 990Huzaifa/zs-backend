import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permission.decorator';
import {
  CreateVendorInvoiceDto,
  EligibleVendorPurchaseQueryDto,
  RemoveVendorInvoiceProofImageDto,
  UpdateVendorInvoiceDto,
  VendorInvoiceListQueryDto,
} from '../auth/dto/vendor-invoice.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { buildActivityContext } from '../common/activity/activity-context';
import { User } from '../database/entities/user.entity';
import { VendorInvoicePdfService } from '../services/pdf/vendor-invoice-pdf.service';
import { VendorInvoicesService } from '../services/vendor-invoices.service';

@Controller('vendor-invoices')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class VendorInvoicesController {
  constructor(
    private readonly vendorInvoicesService: VendorInvoicesService,
    private readonly vendorInvoicePdfService: VendorInvoicePdfService,
  ) {}

  @Post()
  @RequirePermissions('CREATE_VENDOR_INVOICE')
  create(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Body() dto: CreateVendorInvoiceDto,
  ) {
    return this.vendorInvoicesService.create(
      dto,
      buildActivityContext(user, req),
    );
  }

  @Get()
  @RequirePermissions('LIST_VENDOR_INVOICE')
  findAll(@Query() query: VendorInvoiceListQueryDto) {
    return this.vendorInvoicesService.findAll(query);
  }

  /** Unbilled ACCOUNTING purchases for invoice picker (transaction.md Step B). */
  @Get('eligible-purchases')
  @RequirePermissions('CREATE_VENDOR_INVOICE', 'LIST_VENDOR_INVOICE')
  listEligiblePurchases(@Query() query: EligibleVendorPurchaseQueryDto) {
    return this.vendorInvoicesService.listEligiblePurchases(query);
  }

  @Get(':id/pdf')
  @RequirePermissions('VIEW_VENDOR_INVOICE')
  async downloadPdf(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const { buffer, filename } =
      await this.vendorInvoicePdfService.generateById(id);
    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @Get(':id')
  @RequirePermissions('VIEW_VENDOR_INVOICE')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.vendorInvoicesService.findOne(id);
  }

  @Put(':id')
  @RequirePermissions('UPDATE_VENDOR_INVOICE')
  update(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVendorInvoiceDto,
  ) {
    return this.vendorInvoicesService.update(
      id,
      dto,
      buildActivityContext(user, req),
    );
  }

  @Patch(':id/approve')
  @RequirePermissions('APPROVE_VENDOR_INVOICE')
  approve(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.vendorInvoicesService.approve(
      id,
      buildActivityContext(user, req),
    );
  }

  @Patch(':id/pay')
  @RequirePermissions('PAY_VENDOR_INVOICE')
  markPaid(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.vendorInvoicesService.markPaid(
      id,
      buildActivityContext(user, req),
    );
  }

  @Patch(':id/cancel')
  @RequirePermissions('CANCEL_VENDOR_INVOICE')
  cancel(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.vendorInvoicesService.cancel(
      id,
      buildActivityContext(user, req),
    );
  }

  @Delete(':id/proof-images')
  @RequirePermissions('UPDATE_VENDOR_INVOICE')
  removeProofImage(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RemoveVendorInvoiceProofImageDto,
  ) {
    return this.vendorInvoicesService.removeProofImage(
      id,
      dto,
      buildActivityContext(user, req),
    );
  }

  @Delete(':id')
  @RequirePermissions('DELETE_VENDOR_INVOICE')
  remove(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.vendorInvoicesService.remove(
      id,
      buildActivityContext(user, req),
    );
  }
}
