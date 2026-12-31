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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { buildActivityContext } from '../common/activity/activity-context';
import { User } from '../database/entities/user.entity';
import { VendorPdfService } from '../services/pdf/vendor-pdf.service';
import { VendorsService } from '../services/vendors.service';

@Controller('vendors')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class VendorsController {
  constructor(
    private readonly vendorsService: VendorsService,
    private readonly vendorPdfService: VendorPdfService,
  ) {}

  @Post()
  @RequirePermissions('CREATE_VENDOR')
  create(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Body() dto: CreateVendorDto,
  ) {
    return this.vendorsService.create(dto, buildActivityContext(user, req));
  }

  @Get()
  @RequirePermissions('LIST_VENDOR')
  findAll(@Query() query: VendorListQueryDto) {
    return this.vendorsService.findAll(query);
  }

  @Get(':id/pdf')
  @RequirePermissions('VIEW_VENDOR')
  async downloadPdf(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const { buffer, filename } = await this.vendorPdfService.generateById(id);
    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @Get(':id')
  @RequirePermissions('VIEW_VENDOR')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.vendorsService.findOne(id);
  }

  @Put(':id')
  @RequirePermissions('UPDATE_VENDOR')
  update(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVendorDto,
  ) {
    return this.vendorsService.update(id, dto, buildActivityContext(user, req));
  }

  @Patch(':id/status')
  @RequirePermissions('UPDATE_VENDOR')
  changeStatus(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeVendorStatusDto,
  ) {
    return this.vendorsService.changeStatus(
      id,
      dto,
      buildActivityContext(user, req),
    );
  }

  // ── Locations ──

  @Get(':id/locations')
  @RequirePermissions('VIEW_VENDOR')
  listLocations(@Param('id', ParseUUIDPipe) id: string) {
    return this.vendorsService.listLocations(id);
  }

  @Get(':id/locations/:locationId')
  @RequirePermissions('VIEW_VENDOR')
  findLocation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('locationId', ParseUUIDPipe) locationId: string,
  ) {
    return this.vendorsService.findLocation(id, locationId);
  }

  @Post(':id/locations')
  @RequirePermissions('UPDATE_VENDOR')
  createLocation(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateVendorLocationDto,
  ) {
    return this.vendorsService.createLocation(
      id,
      dto,
      buildActivityContext(user, req),
    );
  }

  @Put(':id/locations/:locationId')
  @RequirePermissions('UPDATE_VENDOR')
  updateLocation(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('locationId', ParseUUIDPipe) locationId: string,
    @Body() dto: UpdateVendorLocationDto,
  ) {
    return this.vendorsService.updateLocation(
      id,
      locationId,
      dto,
      buildActivityContext(user, req),
    );
  }

  @Delete(':id/locations/:locationId')
  @RequirePermissions('UPDATE_VENDOR')
  removeLocation(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('locationId', ParseUUIDPipe) locationId: string,
  ) {
    return this.vendorsService.removeLocation(
      id,
      locationId,
      buildActivityContext(user, req),
    );
  }

  // ── Contacts ──

  @Get(':id/contacts')
  @RequirePermissions('VIEW_VENDOR')
  listContacts(@Param('id', ParseUUIDPipe) id: string) {
    return this.vendorsService.listContacts(id);
  }

  @Get(':id/contacts/:contactId')
  @RequirePermissions('VIEW_VENDOR')
  findContact(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contactId', ParseUUIDPipe) contactId: string,
  ) {
    return this.vendorsService.findContact(id, contactId);
  }

  @Post(':id/contacts')
  @RequirePermissions('UPDATE_VENDOR')
  createContact(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateVendorContactDto,
  ) {
    return this.vendorsService.createContact(
      id,
      dto,
      buildActivityContext(user, req),
    );
  }

  @Put(':id/contacts/:contactId')
  @RequirePermissions('UPDATE_VENDOR')
  updateContact(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contactId', ParseUUIDPipe) contactId: string,
    @Body() dto: UpdateVendorContactDto,
  ) {
    return this.vendorsService.updateContact(
      id,
      contactId,
      dto,
      buildActivityContext(user, req),
    );
  }

  @Delete(':id/contacts/:contactId')
  @RequirePermissions('UPDATE_VENDOR')
  removeContact(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contactId', ParseUUIDPipe) contactId: string,
  ) {
    return this.vendorsService.removeContact(
      id,
      contactId,
      buildActivityContext(user, req),
    );
  }

  // ── Banks ──

  @Get(':id/banks')
  @RequirePermissions('VIEW_VENDOR')
  listBanks(@Param('id', ParseUUIDPipe) id: string) {
    return this.vendorsService.listBanks(id);
  }

  @Get(':id/banks/:bankId')
  @RequirePermissions('VIEW_VENDOR')
  findBank(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bankId', ParseUUIDPipe) bankId: string,
  ) {
    return this.vendorsService.findBank(id, bankId);
  }

  @Post(':id/banks')
  @RequirePermissions('UPDATE_VENDOR')
  createBank(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateVendorBankDto,
  ) {
    return this.vendorsService.createBank(
      id,
      dto,
      buildActivityContext(user, req),
    );
  }

  @Put(':id/banks/:bankId')
  @RequirePermissions('UPDATE_VENDOR')
  updateBank(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bankId', ParseUUIDPipe) bankId: string,
    @Body() dto: UpdateVendorBankDto,
  ) {
    return this.vendorsService.updateBank(
      id,
      bankId,
      dto,
      buildActivityContext(user, req),
    );
  }

  @Delete(':id/banks/:bankId')
  @RequirePermissions('UPDATE_VENDOR')
  removeBank(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bankId', ParseUUIDPipe) bankId: string,
  ) {
    return this.vendorsService.removeBank(
      id,
      bankId,
      buildActivityContext(user, req),
    );
  }
}
