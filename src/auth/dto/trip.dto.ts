import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  TripAuditStatus,
  TripDocStatus,
  TripExpenseStatus,
  TripLoadStatus,
  TripLoadType,
  TripStatus,
} from '../../database/entities/trip.entity';
import { TripDriverInputDto } from './trip-driver.dto';

export { TripDriverInputDto } from './trip-driver.dto';

/** Sort fields for `GET /trips`. */
export const TRIP_LIST_SORT_BY = [
  'tripCode',
  'createdAt',
  'tripDate',
  'completedAt',
] as const;
export type TripListSortBy = (typeof TRIP_LIST_SORT_BY)[number];

export const TRIP_LIST_SORT_ORDER = ['ASC', 'DESC'] as const;
export type TripListSortOrder = (typeof TRIP_LIST_SORT_ORDER)[number];

export class CreateTripLoadDto {
  @IsUUID()
  clientId: string;

  @IsUUID()
  biltyId: string;

  @IsOptional()
  @IsString()
  fromDetails?: string | null;

  @IsOptional()
  @IsString()
  toDetails?: string | null;

  @IsOptional()
  @IsString()
  deliveryChallanNumber?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsDateString()
  loadingDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsDateString()
  offLoadingDateTime?: string | null;

  @IsOptional()
  @IsString()
  productDescription?: string | null;

  @IsOptional()
  @IsString()
  address?: string | null;

  @IsOptional()
  @IsEnum(TripLoadStatus)
  status?: TripLoadStatus;
}

export class UpdateTripLoadDto {
  @IsOptional()
  @IsUUID()
  clientId?: string;

  @IsOptional()
  @IsUUID()
  biltyId?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  fromDetails?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  toDetails?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  deliveryChallanNumber?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsDateString()
  loadingDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsDateString()
  offLoadingDateTime?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  productDescription?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  address?: string | null;

  @IsOptional()
  @IsEnum(TripLoadStatus)
  status?: TripLoadStatus;
}

export class CreateTripOfficeExpenseDto {
  @IsUUID()
  assetAccountId: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount: number;

  @IsDateString()
  expenseDate: string;

  /** DB column spelling (`lable`) — same as pump expenses. */
  @IsOptional()
  @IsString()
  lable?: string | null;

  @IsOptional()
  @IsString()
  description?: string | null;

  /** Optional S3 keys for proof images (or upload via proof-images endpoint). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  proofImages?: string[] | null;

  @IsOptional()
  @IsEnum(TripExpenseStatus)
  status?: TripExpenseStatus;
}

export class PumpExpenseLableAmountDto {
  /** DB column spelling (`lable`). */
  @IsString()
  lable: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount: number;
}

export class CreateTripPumpExpenseDto {
  @IsUUID()
  vendorId: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsUUID()
  vendorLocationId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsUUID()
  vendorProductId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  rate?: number;

  @IsOptional()
  @IsString()
  slipNumber?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  quantity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  cashAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  totalAmount?: number;

  @IsDateString()
  expenseDate: string;

  @IsOptional()
  @IsString()
  lable?: string | null;

  /** One voucher can hold multiple { lable, amount } lines. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PumpExpenseLableAmountDto)
  lableAmounts?: PumpExpenseLableAmountDto[] | null;

  @IsOptional()
  @IsString()
  description?: string | null;

  /** Optional S3 keys for proof images (or upload via proof-images endpoint). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  proofImages?: string[] | null;

  @IsOptional()
  @IsEnum(TripExpenseStatus)
  status?: TripExpenseStatus;
}

export class CreateTripAssetExpenseDto {
  @IsUUID()
  assetAccountId: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount: number;

  @IsDateString()
  expenseDate: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  /** Optional S3 keys for proof images (or upload via proof-images endpoint). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  proofImages?: string[] | null;

  @IsOptional()
  @IsEnum(TripExpenseStatus)
  status?: TripExpenseStatus;
}

export class CreateTripDto {
  @IsUUID()
  vehicleId: string;

  /** Legacy: system driver UUIDs. Prefer `drivers` for manual name/phone. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  driverIds?: string[];

  /** System and/or manual drivers — at least one entry required (or `driverIds`). */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TripDriverInputDto)
  drivers?: TripDriverInputDto[];

  @IsDateString()
  tripDate: string;

  @IsOptional()
  @IsString()
  odoReading?: string | null;

  @IsOptional()
  @IsEnum(TripStatus)
  status?: TripStatus;

  @IsOptional()
  @IsEnum(TripDocStatus)
  docStatus?: TripDocStatus;

  @IsOptional()
  @IsEnum(TripAuditStatus)
  auditStatus?: TripAuditStatus;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  auditDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  auditRemark?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  auditBy?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripLoadDto)
  upcountryLoads?: CreateTripLoadDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripLoadDto)
  downcountryLoads?: CreateTripLoadDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripOfficeExpenseDto)
  officeExpenses?: CreateTripOfficeExpenseDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripPumpExpenseDto)
  pumpExpenses?: CreateTripPumpExpenseDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripAssetExpenseDto)
  mtagExpenses?: CreateTripAssetExpenseDto[];

  /** Matches entity field `maintenaceExpenses` / table `trip_maintenace_expenses`. */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripAssetExpenseDto)
  maintenaceExpenses?: CreateTripAssetExpenseDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripAssetExpenseDto)
  otherExpenses?: CreateTripAssetExpenseDto[];
}

export class UpdateTripDto {
  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  /** Legacy: system driver UUIDs. Prefer `drivers` for manual name/phone. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  driverIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TripDriverInputDto)
  drivers?: TripDriverInputDto[];

  @IsOptional()
  @IsDateString()
  tripDate?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  odoReading?: string | null;

  @IsOptional()
  @IsEnum(TripDocStatus)
  docStatus?: TripDocStatus;

  @IsOptional()
  @IsEnum(TripAuditStatus)
  auditStatus?: TripAuditStatus;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  auditDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  auditRemark?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  auditBy?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripLoadDto)
  upcountryLoads?: CreateTripLoadDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripLoadDto)
  downcountryLoads?: CreateTripLoadDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripOfficeExpenseDto)
  officeExpenses?: CreateTripOfficeExpenseDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripPumpExpenseDto)
  pumpExpenses?: CreateTripPumpExpenseDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripAssetExpenseDto)
  mtagExpenses?: CreateTripAssetExpenseDto[];

  /** Matches entity field `maintenaceExpenses` / table `trip_maintenace_expenses`. */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripAssetExpenseDto)
  maintenaceExpenses?: CreateTripAssetExpenseDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTripAssetExpenseDto)
  otherExpenses?: CreateTripAssetExpenseDto[];
}

export class ChangeTripStatusDto {
  @IsEnum(TripStatus)
  status: TripStatus;
}

/** Optional query on `PATCH /trips/:id/status` (used when status = COMPLETED). */
export class ChangeTripStatusQueryDto {
  @IsOptional()
  @IsDateString()
  completedAt?: string;
}

export class ChangeTripDocStatusDto {
  @IsEnum(TripDocStatus)
  docStatus: TripDocStatus;
}

/**
 * Multipart body fields for `POST /trips/:id/documents`
 * (alongside `documents` files). Both optional; if either is set, both required.
 */
export class UploadTripDocumentsDto {
  @IsOptional()
  @IsEnum(TripLoadType)
  loadType?: TripLoadType;

  @IsOptional()
  @IsUUID()
  loadId?: string;
}

export class ChangeTripAuditStatusDto {
  @IsEnum(TripAuditStatus)
  auditStatus: TripAuditStatus;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  auditDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  auditRemark?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  auditBy?: string | null;
}

export class ChangeTripLoadStatusDto {
  @IsEnum(TripLoadStatus)
  status: TripLoadStatus;
}

export class ChangeTripExpenseStatusDto {
  @IsEnum(TripExpenseStatus)
  status: TripExpenseStatus;
}

/** Partial edit — pending: account/vendor allowed; paid: amount/date/lable/description only. */
export class UpdateTripOfficeExpenseDto {
  @IsOptional()
  @IsUUID()
  assetAccountId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsDateString()
  expenseDate?: string;

  /** DB column spelling (`lable`) — same as pump expenses. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  lable?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsArray()
  @IsString({ each: true })
  proofImages?: string[] | null;
}

export class UpdateTripPumpExpenseDto {
  @IsOptional()
  @IsUUID()
  vendorId?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsUUID()
  vendorLocationId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsUUID()
  vendorProductId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  rate?: number;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  slipNumber?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  quantity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  cashAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  totalAmount?: number;

  @IsOptional()
  @IsDateString()
  expenseDate?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  lable?: string | null;

  /** One voucher can hold multiple { lable, amount } lines. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PumpExpenseLableAmountDto)
  lableAmounts?: PumpExpenseLableAmountDto[] | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsArray()
  @IsString({ each: true })
  proofImages?: string[] | null;
}

export class UpdateTripAssetExpenseDto {
  @IsOptional()
  @IsUUID()
  assetAccountId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsDateString()
  expenseDate?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsArray()
  @IsString({ each: true })
  proofImages?: string[] | null;
}

export class RemoveTripExpenseProofImageDto {
  @IsString()
  @MinLength(1)
  key: string;
}

export class TripListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 10;

  /**
   * Matches tripCode, odoReading, vehicle regNo,
   * UC/DC load deliveryChallanNumber. (Not driver name.)
   */
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(TripStatus)
  status?: TripStatus;

  @IsOptional()
  @IsEnum(TripDocStatus)
  docStatus?: TripDocStatus;

  @IsOptional()
  @IsEnum(TripAuditStatus)
  auditStatus?: TripAuditStatus;

  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @IsOptional()
  @IsUUID()
  driverId?: string;

  @IsOptional()
  @IsUUID()
  clientId?: string;

  /** Only trips that include this bilty on a non-cancelled UC/DC load. */
  @IsOptional()
  @IsUUID()
  biltyId?: string;

  @IsOptional()
  @IsDateString()
  tripDateFrom?: string;

  @IsOptional()
  @IsDateString()
  tripDateTo?: string;

  /**
   * Sort column. Default `createdAt`.
   * Use `tripCode` for trip-code order (e.g. TRP-00001 …).
   */
  @IsOptional()
  @IsIn([...TRIP_LIST_SORT_BY])
  sortBy?: TripListSortBy;

  /** Sort direction. Default `DESC` (`ASC` when `sortBy=tripCode` if omitted). */
  @IsOptional()
  @IsIn([...TRIP_LIST_SORT_ORDER])
  sortOrder?: TripListSortOrder;
}
