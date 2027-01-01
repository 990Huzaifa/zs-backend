import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { RequirePermissions } from '../auth/decorators/require-permission.decorator';
import { ChartOfAccountListUtilityQueryDto } from '../auth/dto/chart-of-account.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { AssignedTo, VehicleStatus } from '../database/entities/vehicle.entity';
import {
  RateStatus,
  VendorStatus,
} from '../database/entities/vendor/vendor.entity';
import { AssignedDriversService } from '../services/assigned-drivers.service';
import { ChartOfAccountsService } from '../services/chart-of-accounts.service';
import { ClientRatesService } from '../services/client-rates.service';
import { ClientsService } from '../services/clients.service';
import { DriversService } from '../services/drivers.service';
import { GeoService } from '../services/geo.service';
import { RolesService } from '../services/roles.service';
import { TaxRulesService } from '../services/tax-rules.service';
import { VehicleCapacitiesService } from '../services/vehicle-capacities.service';
import { VehicleSizesService } from '../services/vehicle-sizes.service';
import { VehicleTypesService } from '../services/vehicle-types.service';
import { VendorCategoriesService } from '../services/vendor-categories.service';
import { VendorRatesService } from '../services/vendor-rates.service';
import { VendorsService } from '../services/vendors.service';
import { VehiclesService } from '../services/vehicles.service';
import { BiltyLoadType, BiltyStatus } from '../database/entities/bilty.entity';
import {
  ClientCategory,
  ClientStatus,
} from '../database/entities/client.entity';
import {
  DriverStatus,
  EmployeerType,
} from '../database/entities/driver.entity';
import { TripStatus } from '../database/entities/trip.entity';
import { ClientInvoiceStatus } from '../database/entities/client-invoice.entity';
import { BiltysService } from '../services/biltys.service';
import { TransportationProductsService } from '../services/transportation-products.service';
import { ClientInvoicesService } from '../services/client-invoices.service';
import { TripsService } from '../services/trips.service';
import { TransportationProductUtilityQueryDto } from '../auth/dto/transportation-product.dto';
import { BanksService } from '../services/banks.service';
import { ShopsService } from '../services/shops.service';
import { ShopCategoriesService } from '../services/shop-categories.service';
import { WarehousesService } from '../services/warehouses.service';
import { PrimaryInventoryService } from '../services/primary-inventory.service';
import { MaintenanceBatchStatus } from '../database/entities/maintenance/maintenance-inventory.entity';
import { MaintenanceInventoryService } from '../services/maintenance-inventory.service';
import { EmployeesService } from '../services/employees.service';
import { DepartmentsService } from '../services/departments.service';
import { EmployeeSalariesService } from '../services/employee-salaries.service';
import { PayPeriodsService } from '../services/pay-periods.service';
import { PayrollRunsService } from '../services/payroll-runs.service';
import { PayslipsService } from '../services/payslips.service';
import { BreakPoliciesService } from '../services/break-policies.service';
import { ShiftsService } from '../services/shifts.service';
import { EmploymentType } from '../database/entities/hr/employee.entity';
import {
  PayPeriodStatus,
  PayrollRunStatus,
  PayslipStatus,
} from '../database/entities/hr/payroll.entity';
import { TaxRuleType } from '../database/entities/tax-rule.entity';

class PermissionsUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;
}

class EmployeeListUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;
}

class EmployeeAvailableUsersUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;
}

class DepartmentListUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;
}

class WarehouseUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID()
  clientId?: string;
}

class PrimaryInventoryUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 100;
}

class EmployeeSalaryUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isActive?: boolean;
}

class PayPeriodUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(PayPeriodStatus)
  status?: PayPeriodStatus;
}

class PayrollRunUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID()
  payPeriodId?: string;

  @IsOptional()
  @IsEnum(PayrollRunStatus)
  status?: PayrollRunStatus;
}

class PayslipUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID()
  payrollRunId?: string;

  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @IsOptional()
  @IsEnum(PayslipStatus)
  status?: PayslipStatus;
}

class BreakPolicyUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;
}

class ShiftUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isActive?: boolean;
}

class BanksUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;
}

class ShopsUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  /** Filter shops by category */
  @IsOptional()
  @IsUUID()
  shopCategoryId?: string;
}

class ShopCategoryUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;
}

class TaxTypesUtilityQueryDto {
  /** SALES_TAX → saleTaxTypeIds; WITH_HOLDING_TAX → withHoldingTaxTypeIds */
  @IsIn([TaxRuleType.SALES_TAX, TaxRuleType.WITH_HOLDING_TAX])
  type: TaxRuleType.SALES_TAX | TaxRuleType.WITH_HOLDING_TAX;

  @IsOptional()
  @IsString()
  search?: string;

  /** Default ACTIVE — currently effective rules for client form */
  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'EXPIRED', 'UPCOMING'])
  displayStatus?: 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'UPCOMING';
}

class VendorCategoryUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;
}

class VendorUtilityQueryDto {
  @IsOptional()
  @IsUUID()
  vendorCategoryId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  /** Default ACTIVE */
  @IsOptional()
  @IsEnum(VendorStatus)
  status?: VendorStatus;
}

class VendorProductUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;
}

class VendorRateUtilityQueryDto {
  /** Default ACTIVE */
  @IsOptional()
  @IsEnum(RateStatus)
  status?: RateStatus;

  /** Optional — scope rates to one vendor location. */
  @IsOptional()
  @IsUUID()
  locationId?: string;
}

class VendorProductHighestRateQueryDto {
  /**
   * As-of date (YYYY-MM-DD). Price is reconstructed from `vendor_rate_logs`
   * for that calendar day (not only today's ACTIVE price).
   */
  @IsDateString()
  date: string;

  /** Optional — scope to one vendor instead of highest across all. */
  @IsOptional()
  @IsUUID()
  vendorId?: string;

  /** Optional — scope to one vendor location. */
  @IsOptional()
  @IsUUID()
  locationId?: string;
}

class VehicleUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  /** Default ACTIVE */
  @IsOptional()
  @IsEnum(VehicleStatus)
  status?: VehicleStatus;

  @IsOptional()
  @IsEnum(AssignedTo)
  assignedTo?: AssignedTo;

  @IsOptional()
  @IsUUID()
  vehicleTypeId?: string;

  @IsOptional()
  @IsUUID()
  vehicleSizeId?: string;

  @IsOptional()
  @IsUUID()
  vehicleCapacityId?: string;
}

class VehicleMasterUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  /**
   * Optional; accepted for cascade UIs but not required.
   * Size/capacity masters are independent of type.
   */
  @IsOptional()
  @IsUUID()
  vehicleTypeId?: string;

  /** Default true (active only) */
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  })
  @IsBoolean()
  isActive?: boolean;
}

class VehicleDriversUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;
}

class VehicleClientsUtilityQueryDto {
  @IsOptional()
  @IsUUID()
  pickupLocationId?: string;

  @IsOptional()
  @IsUUID()
  dropoffLocationId?: string;

  @IsOptional()
  @IsString()
  search?: string;
}

class ClientsByMastersUtilityQueryDto {
  @IsUUID()
  vehicleTypeId: string;

  @IsOptional()
  @IsUUID()
  vehicleSizeId?: string;

  @IsOptional()
  @IsUUID()
  vehicleCapacityId?: string;

  @IsOptional()
  @IsUUID()
  pickupLocationId?: string;

  @IsOptional()
  @IsUUID()
  dropoffLocationId?: string;

  @IsOptional()
  @IsString()
  search?: string;
}

class DriversByVehicleUtilityQueryDto {
  @IsUUID()
  vehicleId: string;

  @IsOptional()
  @IsString()
  search?: string;
}

class ClientListUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  /** Default ACTIVE */
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined
      ? undefined
      : String(value).trim().toUpperCase(),
  )
  @IsEnum(ClientStatus)
  status?: ClientStatus;

  /**
   * Optional filter: COMPANY | TRANSPORTER | BROKER.
   * Example: GET /utilities/clients/list?category=TRANSPORTER
   */
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined
      ? undefined
      : String(value).trim().toUpperCase(),
  )
  @IsEnum(ClientCategory)
  category?: ClientCategory;
}

class DriverListUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  /** Default ACTIVE */
  @IsOptional()
  @IsEnum(DriverStatus)
  status?: DriverStatus;

  @IsOptional()
  @IsEnum(EmployeerType)
  employeerType?: EmployeerType;

  /**
   * When set, only drivers currently ASSIGNED to this vehicle
   * (same filter as GET /utilities/drivers?vehicleId= / vehicles/:id/drivers).
   */
  @IsOptional()
  @IsUUID()
  vehicleId?: string;
}

class ClientLocationsUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  /** Default ACTIVE */
  @IsOptional()
  @IsEnum(ClientStatus)
  status?: ClientStatus;
}

class BiltyListUtilityQueryDto {
  /** Search by ref number / bilty code */
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(BiltyStatus)
  status?: BiltyStatus;

  @IsOptional()
  @IsUUID()
  clientId?: string;

  @IsOptional()
  @IsUUID()
  brokerId?: string;

  @IsOptional()
  @IsUUID()
  transporterId?: string;

  /** UP_COUNTRY / DOWN_COUNTRY for trip load pickers */
  @IsOptional()
  @IsEnum(BiltyLoadType)
  loadType?: BiltyLoadType;

  /**
   * Only biltys with no non-cancelled trip load.
   * With `tripId`: also allow biltys already on that trip (edit).
   */
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  })
  @IsBoolean()
  unassigned?: boolean;

  @IsOptional()
  @IsUUID()
  tripId?: string;

  @IsOptional()
  @IsUUID()
  driverId?: string;

  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @IsOptional()
  @IsString()
  vehicleRegNo?: string;

  @IsOptional()
  @IsUUID()
  vehicleTypeId?: string;

  @IsOptional()
  @IsUUID()
  vehicleSizeId?: string;

  @IsOptional()
  @IsUUID()
  vehicleCapacityId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 100;
}

class BiltyVehiclesUtilityQueryDto {
  /** Filter vehicle reg (fleet or free-text on bilty) */
  @IsOptional()
  @IsString()
  search?: string;
}

class TripListUtilityQueryDto {
  /** Matches tripCode or vehicle regNo */
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID()
  clientId?: string;

  @IsOptional()
  @IsEnum(TripStatus)
  tripStatus?: TripStatus;

  /** Filter by trip vehicle */
  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  /**
   * true  → trips that have at least one downcountry load
   * false → trips that have at least one upcountry load
   */
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  })
  @IsBoolean()
  isDCLoad?: boolean;

  /** Trip issue date range start (YYYY-MM-DD) */
  @IsOptional()
  @IsDateString()
  startDate?: string;

  /** Trip issue date range end (YYYY-MM-DD) */
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

class ClientInvoiceListUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID()
  clientId?: string;

  /** Default PENDING */
  @IsOptional()
  @IsEnum(ClientInvoiceStatus)
  invoiceStatus?: ClientInvoiceStatus;
}

class MaintenanceStockProductUtilityQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  /** Default true — only products with availableQuantity > 0 */
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  })
  @IsBoolean()
  inStockOnly?: boolean;
}

class MaintenanceBatchUtilityQueryDto {
  @IsUUID()
  productId: string;

  @IsOptional()
  @IsString()
  search?: string;

  /** Default active */
  @IsOptional()
  @IsEnum(MaintenanceBatchStatus)
  status?: MaintenanceBatchStatus;

  /** Default true — only batches with availableQuantity > 0 */
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  })
  @IsBoolean()
  inStockOnly?: boolean;
}

/**
 * Lightweight lookup endpoints for admin forms (role creation, client tax, trip expenses).
 */
@Controller('utilities')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class UtilitiesController {
  constructor(
    private readonly rolesService: RolesService,
    private readonly taxRulesService: TaxRulesService,
    private readonly vendorCategoriesService: VendorCategoriesService,
    private readonly vendorsService: VendorsService,
    private readonly vendorRatesService: VendorRatesService,
    private readonly vehiclesService: VehiclesService,
    private readonly vehicleTypesService: VehicleTypesService,
    private readonly vehicleSizesService: VehicleSizesService,
    private readonly vehicleCapacitiesService: VehicleCapacitiesService,
    private readonly assignedDriversService: AssignedDriversService,
    private readonly clientRatesService: ClientRatesService,
    private readonly clientsService: ClientsService,
    private readonly driversService: DriversService,
    private readonly geoService: GeoService,
    private readonly biltysService: BiltysService,
    private readonly transportationProductsService: TransportationProductsService,
    private readonly tripsService: TripsService,
    private readonly clientInvoicesService: ClientInvoicesService,
    private readonly banksService: BanksService,
    private readonly shopsService: ShopsService,
    private readonly shopCategoriesService: ShopCategoriesService,
    private readonly warehousesService: WarehousesService,
    private readonly primaryInventoryService: PrimaryInventoryService,
    private readonly chartOfAccountsService: ChartOfAccountsService,
    private readonly maintenanceInventoryService: MaintenanceInventoryService,
    private readonly employeesService: EmployeesService,
    private readonly departmentsService: DepartmentsService,
    private readonly employeeSalariesService: EmployeeSalariesService,
    private readonly payPeriodsService: PayPeriodsService,
    private readonly payrollRunsService: PayrollRunsService,
    private readonly payslipsService: PayslipsService,
    private readonly breakPoliciesService: BreakPoliciesService,
    private readonly shiftsService: ShiftsService,
  ) {}

  /**
   * Employees dropdown (HR pickers, payroll, assignments).
   * Returns id, label, name, userCode, phone, email, designation, department.
   */
  @Get('employees/list')
  @RequirePermissions(
    'LIST_EMPLOYEE',
    'VIEW_EMPLOYEE',
    'CREATE_EMPLOYEE',
    'UPDATE_EMPLOYEE',
    'LIST_DEPARTMENT',
    'VIEW_DEPARTMENT',
  )
  listEmployees(@Query() query: EmployeeListUtilityQueryDto) {
    return this.employeesService.listUtility({
      search: query.search,
      departmentId: query.departmentId,
      employmentType: query.employmentType,
    });
  }

  /**
   * Users that do not yet have an employee profile (Add Employee → Link existing user).
   * Limited to USER and DRIVER roles.
   */
  @Get('employees/available-users')
  @RequirePermissions('CREATE_EMPLOYEE', 'LIST_EMPLOYEE', 'VIEW_EMPLOYEE')
  listAvailableUsersForEmployee(
    @Query() query: EmployeeAvailableUsersUtilityQueryDto,
  ) {
    return this.employeesService.listAvailableUsers({ search: query.search });
  }

  /**
   * Departments dropdown.
   */
  @Get('departments')
  @RequirePermissions(
    'LIST_DEPARTMENT',
    'VIEW_DEPARTMENT',
    'CREATE_EMPLOYEE',
    'UPDATE_EMPLOYEE',
    'LIST_EMPLOYEE',
    'VIEW_EMPLOYEE',
  )
  listDepartments(@Query() query: DepartmentListUtilityQueryDto) {
    return this.departmentsService.listUtility({ search: query.search });
  }

  /**
   * Employee salary structures dropdown.
   */
  @Get('employee-salaries')
  @RequirePermissions(
    'LIST_EMPLOYEE_SALARY',
    'VIEW_EMPLOYEE_SALARY',
    'CREATE_PAYROLL_RUN',
    'LIST_PAYROLL_RUN',
    'VIEW_PAYROLL_RUN',
  )
  listEmployeeSalaries(@Query() query: EmployeeSalaryUtilityQueryDto) {
    return this.employeeSalariesService.listUtility({
      search: query.search,
      employeeId: query.employeeId,
      isActive: query.isActive,
    });
  }

  /**
   * Pay periods dropdown.
   */
  @Get('pay-periods')
  @RequirePermissions(
    'LIST_PAY_PERIOD',
    'VIEW_PAY_PERIOD',
    'CREATE_PAYROLL_RUN',
    'LIST_PAYROLL_RUN',
    'VIEW_PAYROLL_RUN',
  )
  listPayPeriods(@Query() query: PayPeriodUtilityQueryDto) {
    return this.payPeriodsService.listUtility({
      search: query.search,
      status: query.status,
    });
  }

  /**
   * Payroll runs dropdown.
   */
  @Get('payroll-runs')
  @RequirePermissions(
    'LIST_PAYROLL_RUN',
    'VIEW_PAYROLL_RUN',
    'LIST_PAYSLIP',
    'VIEW_PAYSLIP',
  )
  listPayrollRuns(@Query() query: PayrollRunUtilityQueryDto) {
    return this.payrollRunsService.listUtility({
      search: query.search,
      payPeriodId: query.payPeriodId,
      status: query.status,
    });
  }

  /**
   * Payslips dropdown.
   */
  @Get('payslips')
  @RequirePermissions(
    'LIST_PAYSLIP',
    'VIEW_PAYSLIP',
    'LIST_PAYROLL_RUN',
    'VIEW_PAYROLL_RUN',
  )
  listPayslips(@Query() query: PayslipUtilityQueryDto) {
    return this.payslipsService.listUtility({
      search: query.search,
      payrollRunId: query.payrollRunId,
      employeeId: query.employeeId,
      status: query.status,
    });
  }

  /**
   * Break policies dropdown (shift form pickers).
   */
  @Get('break-policies')
  @RequirePermissions(
    'LIST_BREAK_POLICY',
    'VIEW_BREAK_POLICY',
    'CREATE_SHIFT',
    'UPDATE_SHIFT',
    'LIST_SHIFT',
    'VIEW_SHIFT',
  )
  listBreakPolicies(@Query() query: BreakPolicyUtilityQueryDto) {
    return this.breakPoliciesService.listUtility({ search: query.search });
  }

  /**
   * Shifts dropdown (assignment / roster pickers).
   */
  @Get('shifts')
  @RequirePermissions(
    'LIST_SHIFT',
    'VIEW_SHIFT',
    'CREATE_SHIFT',
    'UPDATE_SHIFT',
    'CREATE_EMPLOYEE',
    'UPDATE_EMPLOYEE',
    'LIST_EMPLOYEE',
    'VIEW_EMPLOYEE',
  )
  listShifts(@Query() query: ShiftUtilityQueryDto) {
    return this.shiftsService.listUtility({
      search: query.search,
      isActive: query.isActive,
    });
  }

  /**
   * Chart of accounts picker — children of one or more parent codes with current balance.
   * Example: `?parentCode=1-1-1&parentCode=1-1-2` or `?parentCode=1-1-1,5`
   */
  @Get('chart-of-accounts/list')
  @RequirePermissions(
    'LIST_CHART_OF_ACCOUNT',
    'VIEW_CHART_OF_ACCOUNT',
    'LIST_CLIENT_VOUCHER',
    'VIEW_CLIENT_VOUCHER',
    'CREATE_CLIENT_VOUCHER',
    'UPDATE_CLIENT_VOUCHER',
    'LIST_VENDOR_VOUCHER',
    'VIEW_VENDOR_VOUCHER',
    'CREATE_VENDOR_VOUCHER',
    'UPDATE_VENDOR_VOUCHER',
    'LIST_MAINTENANCE_VOUCHER',
    'VIEW_MAINTENANCE_VOUCHER',
    'CREATE_MAINTENANCE_VOUCHER',
    'UPDATE_MAINTENANCE_VOUCHER',
    'LIST_EXPENSE_VOUCHER',
    'VIEW_EXPENSE_VOUCHER',
    'CREATE_EXPENSE_VOUCHER',
    'UPDATE_EXPENSE_VOUCHER',
    'LIST_CONTRA_VOUCHER',
    'VIEW_CONTRA_VOUCHER',
    'CREATE_CONTRA_VOUCHER',
    'UPDATE_CONTRA_VOUCHER',
  )
  listChartOfAccounts(@Query() query: ChartOfAccountListUtilityQueryDto) {
    return this.chartOfAccountsService.listUtility(query);
  }

  /**
   * Banks dropdown (cheque / bank pickers on vouchers & forms).
   */
  @Get('banks')
  @RequirePermissions(
    'LIST_CLIENT_VOUCHER',
    'VIEW_CLIENT_VOUCHER',
    'CREATE_CLIENT_VOUCHER',
    'UPDATE_CLIENT_VOUCHER',
    'LIST_VENDOR_VOUCHER',
    'VIEW_VENDOR_VOUCHER',
    'CREATE_VENDOR_VOUCHER',
    'UPDATE_VENDOR_VOUCHER',
    'LIST_MAINTENANCE_VOUCHER',
    'VIEW_MAINTENANCE_VOUCHER',
    'CREATE_MAINTENANCE_VOUCHER',
    'UPDATE_MAINTENANCE_VOUCHER',
    'LIST_EXPENSE_VOUCHER',
    'VIEW_EXPENSE_VOUCHER',
    'CREATE_EXPENSE_VOUCHER',
    'UPDATE_EXPENSE_VOUCHER',
    'LIST_CONTRA_VOUCHER',
    'VIEW_CONTRA_VOUCHER',
    'CREATE_CONTRA_VOUCHER',
    'UPDATE_CONTRA_VOUCHER',
  )
  listBanks(@Query() query: BanksUtilityQueryDto) {
    return this.banksService.listUtility({ search: query.search });
  }

  /**
   * Warehouses dropdown — id + warehouseCode (label).
   */
  @Get('warehouses')
  @RequirePermissions(
    'LIST_WAREHOUSE',
    'VIEW_WAREHOUSE',
    'CREATE_WAREHOUSE',
    'UPDATE_WAREHOUSE',
    'LIST_BILTY',
    'VIEW_BILTY',
    'CREATE_BILTY',
    'UPDATE_BILTY',
  )
  listWarehouses(@Query() query: WarehouseUtilityQueryDto) {
    return this.warehousesService.listUtility({
      search: query.search,
      clientId: query.clientId,
    });
  }

  /**
   * Primary inventory dropdown — id + primaryCode (label).
   */
  @Get('primary-inventory')
  @RequirePermissions(
    'LIST_PRIMARY_INVENTORY',
    'VIEW_PRIMARY_INVENTORY',
    'CREATE_PRIMARY_INVENTORY',
    'UPDATE_PRIMARY_INVENTORY',
  )
  listPrimaryInventory(@Query() query: PrimaryInventoryUtilityQueryDto) {
    return this.primaryInventoryService.listUtility({
      search: query.search,
      warehouseId: query.warehouseId,
      limit: query.limit,
    });
  }

  /**
   * Shops / branches dropdown.
   */
  @Get('shops')
  @RequirePermissions('LIST_SHOP', 'VIEW_SHOP', 'CREATE_SHOP', 'UPDATE_SHOP')
  listShops(@Query() query: ShopsUtilityQueryDto) {
    return this.shopsService.listUtility({
      search: query.search,
      shopCategoryId: query.shopCategoryId,
    });
  }

  /**
   * Shop categories dropdown.
   */
  @Get('shop-categories')
  @RequirePermissions(
    'LIST_SHOP_CATEGORY',
    'VIEW_SHOP_CATEGORY',
    'LIST_SHOP',
    'VIEW_SHOP',
    'CREATE_SHOP',
    'UPDATE_SHOP',
  )
  listShopCategories(@Query() query: ShopCategoryUtilityQueryDto) {
    return this.shopCategoriesService.listUtility({ search: query.search });
  }

  /**
   * Geo lookup — city by id (includes state + country for cascade prefill).
   */
  @Get('cities/:cityId')
  @RequirePermissions(
    'LIST_CITY',
    'VIEW_CITY',
    'LIST_CLIENT',
    'VIEW_CLIENT',
    'CREATE_CLIENT',
    'UPDATE_CLIENT',
    'LIST_CLIENT_RATE',
    'VIEW_CLIENT_RATE',
    'CREATE_CLIENT_RATE',
    'UPDATE_CLIENT_RATE',
  )
  getCityById(@Param('cityId') cityId: string) {
    return this.geoService.getCityUtility(cityId);
  }

  /**
   * Geo lookup — state by id (includes country for cascade prefill).
   */
  @Get('states/:stateId')
  @RequirePermissions(
    'LIST_STATE',
    'VIEW_STATE',
    'LIST_CLIENT',
    'VIEW_CLIENT',
    'CREATE_CLIENT',
    'UPDATE_CLIENT',
    'LIST_CLIENT_RATE',
    'VIEW_CLIENT_RATE',
    'CREATE_CLIENT_RATE',
    'UPDATE_CLIENT_RATE',
  )
  getStateById(@Param('stateId') stateId: string) {
    return this.geoService.getStateUtility(stateId);
  }

  /**
   * Permission list for role create/edit checkboxes.
   * Accessible with VIEW_PERMISSION, CREATE_ROLE, or UPDATE_ROLE.
   */
  @Get('permissions')
  @RequirePermissions(
    'LIST_PERMISSION',
    'VIEW_PERMISSION',
    'CREATE_ROLE',
    'UPDATE_ROLE',
  )
  listPermissions(@Query() query: PermissionsUtilityQueryDto) {
    return this.rolesService.listPermissionsUtility(query.search);
  }

  /**
   * Tax-rule options for client create & edit.
   * `type=SALES_TAX` → saleTaxTypeIds; `type=WITH_HOLDING_TAX` → withHoldingTaxTypeIds.
   * Defaults to currently effective ACTIVE rules.
   */
  @Get('tax-types')
  @RequirePermissions(
    'LIST_CLIENT',
    'VIEW_CLIENT',
    'CREATE_CLIENT',
    'UPDATE_CLIENT',
    'LIST_TAX_RULE',
    'VIEW_TAX_RULE',
  )
  listTaxTypes(@Query() query: TaxTypesUtilityQueryDto) {
    return this.taxRulesService.listTaxTypesUtility({
      type: query.type,
      search: query.search,
      displayStatus: query.displayStatus ?? 'ACTIVE',
    });
  }

  /**
   * Vehicle masters — types dropdown (default active).
   * Check `measurement` to decide size vs capacity filter next.
   */
  @Get('vehicle-types')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VEHICLE',
    'VIEW_VEHICLE',
    'LIST_VEHICLE_TYPE',
    'VIEW_VEHICLE_TYPE',
    'CREATE_VEHICLE',
    'UPDATE_VEHICLE',
  )
  listVehicleTypes(@Query() query: VehicleMasterUtilityQueryDto) {
    return this.vehicleTypesService.listUtility({
      search: query.search,
      isActive: query.isActive,
    });
  }

  /**
   * Vehicle masters — sizes dropdown (default active).
   * Use when selected type measurement is SIZE.
   */
  @Get('vehicle-sizes')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VEHICLE',
    'VIEW_VEHICLE',
    'LIST_VEHICLE_SIZE',
    'VIEW_VEHICLE_SIZE',
    'CREATE_VEHICLE',
    'UPDATE_VEHICLE',
  )
  listVehicleSizes(@Query() query: VehicleMasterUtilityQueryDto) {
    return this.vehicleSizesService.listUtility({
      search: query.search,
      isActive: query.isActive,
    });
  }

  /**
   * Transportation products dropdown (default active).
   */
  @Get('transportation-products')
  @RequirePermissions(
    'LIST_TRANSPORTATION_PRODUCT',
    'VIEW_TRANSPORTATION_PRODUCT',
    'CREATE_BILTY',
    'UPDATE_BILTY',
    'LIST_BILTY',
    'VIEW_BILTY',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_TRIP',
    'VIEW_TRIP',
  )
  listTransportationProducts(
    @Query() query: TransportationProductUtilityQueryDto,
  ) {
    return this.transportationProductsService.listUtility({
      search: query.search,
      status: query.status,
    });
  }

  /**
   * Vehicle masters — capacities dropdown (default active).
   * Use when selected type measurement is CAPACITY.
   */
  @Get('vehicle-capacities')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VEHICLE',
    'VIEW_VEHICLE',
    'LIST_VEHICLE_CAPACITY',
    'VIEW_VEHICLE_CAPACITY',
    'CREATE_VEHICLE',
    'UPDATE_VEHICLE',
  )
  listVehicleCapacities(@Query() query: VehicleMasterUtilityQueryDto) {
    return this.vehicleCapacitiesService.listUtility({
      search: query.search,
      isActive: query.isActive,
    });
  }

  /**
   * Trip create — vehicles for dropdown (default ACTIVE).
   * Filter by type / size / capacity after master picks.
   */
  @Get('vehicles')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VEHICLE',
    'VIEW_VEHICLE',
  )
  listVehicles(@Query() query: VehicleUtilityQueryDto) {
    return this.vehiclesService.listUtility({
      search: query.search,
      status: query.status,
      assignedTo: query.assignedTo,
      vehicleTypeId: query.vehicleTypeId,
      vehicleSizeId: query.vehicleSizeId,
      vehicleCapacityId: query.vehicleCapacityId,
    });
  }

  /**
   * Trip create — drivers ASSIGNED to a vehicle.
   * Prefer this for trip form: ?vehicleId=
   */
  @Get('drivers')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VEHICLE',
    'VIEW_VEHICLE',
    'LIST_DRIVER',
    'VIEW_DRIVER',
  )
  listDriversByVehicle(@Query() query: DriversByVehicleUtilityQueryDto) {
    return this.assignedDriversService.listDriversUtilityForVehicle(
      query.vehicleId,
      { search: query.search },
    );
  }

  /**
   * Trip create — ACTIVE clients with client-rates for type + size/capacity.
   * SIZE types require vehicleSizeId; CAPACITY types require vehicleCapacityId.
   */
  @Get('clients')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_CLIENT',
    'VIEW_CLIENT',
    'LIST_CLIENT_RATE',
    'VIEW_CLIENT_RATE',
  )
  listClientsByMasters(@Query() query: ClientsByMastersUtilityQueryDto) {
    return this.clientRatesService.listClientsUtilityByMasters({
      vehicleTypeId: query.vehicleTypeId,
      vehicleSizeId: query.vehicleSizeId,
      vehicleCapacityId: query.vehicleCapacityId,
      pickupLocationId: query.pickupLocationId,
      dropoffLocationId: query.dropoffLocationId,
      search: query.search,
    });
  }

  /**
   * Trip create step 2 — drivers ASSIGNED to the selected vehicle.
   */
  @Get('vehicles/:vehicleId/drivers')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VEHICLE',
    'VIEW_VEHICLE',
    'LIST_DRIVER',
    'VIEW_DRIVER',
  )
  listVehicleDrivers(
    @Param('vehicleId', ParseUUIDPipe) vehicleId: string,
    @Query() query: VehicleDriversUtilityQueryDto,
  ) {
    return this.assignedDriversService.listDriversUtilityForVehicle(vehicleId, {
      search: query.search,
    });
  }

  /**
   * Trip create step 3 — ACTIVE clients with rates matching vehicle
   * type + size/capacity (optional pickup/dropoff filter).
   */
  @Get('vehicles/:vehicleId/clients')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VEHICLE',
    'VIEW_VEHICLE',
    'LIST_CLIENT',
    'VIEW_CLIENT',
    'LIST_CLIENT_RATE',
    'VIEW_CLIENT_RATE',
  )
  listVehicleClients(
    @Param('vehicleId', ParseUUIDPipe) vehicleId: string,
    @Query() query: VehicleClientsUtilityQueryDto,
  ) {
    return this.clientRatesService.listClientsUtilityForVehicle(vehicleId, {
      pickupLocationId: query.pickupLocationId,
      dropoffLocationId: query.dropoffLocationId,
      search: query.search,
    });
  }

  /**
   * Trip expense chain step 1 — vendor categories for dropdown.
   */
  @Get('vendor-categories')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VENDOR',
    'VIEW_VENDOR',
    'CREATE_VENDOR',
    'UPDATE_VENDOR',
    'LIST_VENDOR_RATE',
    'VIEW_VENDOR_RATE',
  )
  listVendorCategories(@Query() query: VendorCategoryUtilityQueryDto) {
    return this.vendorCategoriesService.listUtility(query.search);
  }

  /**
   * Trip expense chain step 2 — vendors filtered by category.
   */
  @Get('vendors')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VENDOR',
    'VIEW_VENDOR',
    'CREATE_VENDOR',
    'UPDATE_VENDOR',
    'LIST_VENDOR_RATE',
    'VIEW_VENDOR_RATE',
  )
  listVendors(@Query() query: VendorUtilityQueryDto) {
    return this.vendorsService.listUtility({
      vendorCategoryId: query.vendorCategoryId,
      search: query.search,
      status: query.status,
    });
  }

  /**
   * Trip expense chain — locations for the selected vendor.
   */
  @Get('vendors/:vendorId/locations')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VENDOR',
    'VIEW_VENDOR',
    'CREATE_VENDOR',
    'UPDATE_VENDOR',
    'LIST_VENDOR_RATE',
    'VIEW_VENDOR_RATE',
  )
  async listVendorLocations(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
  ) {
    const data = await this.vendorsService.listLocations(vendorId);
    return { data };
  }

  /**
   * Trip expense chain step 3 — products that have rates for this vendor.
   */
  @Get('vendors/:vendorId/products')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VENDOR',
    'VIEW_VENDOR',
    'CREATE_VENDOR',
    'UPDATE_VENDOR',
    'LIST_VENDOR_RATE',
    'VIEW_VENDOR_RATE',
  )
  listVendorProducts(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @Query() query: VendorProductUtilityQueryDto,
  ) {
    return this.vendorRatesService.listProductsUtility(vendorId, query.search);
  }

  /**
   * Trip expense chain step 4 — rates for vendor + product (default ACTIVE).
   * Use `suggestedRate` to prefill the Rate field.
   */
  @Get('vendors/:vendorId/products/:productId/rates')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VENDOR',
    'VIEW_VENDOR',
    'CREATE_VENDOR',
    'UPDATE_VENDOR',
    'LIST_VENDOR_RATE',
    'VIEW_VENDOR_RATE',
  )
  listVendorProductRates(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: VendorRateUtilityQueryDto,
  ) {
    return this.vendorRatesService.listRatesUtility({
      vendorId,
      productId,
      locationId: query.locationId,
      status: query.status,
    });
  }

  /**
   * Highest vendor rate for a product as of `date` (from rate logs).
   * Query: `date` (required), optional `vendorId` to scope one vendor.
   */
  @Get('vendor-products/:productId/highest-rate')
  @RequirePermissions(
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_VENDOR',
    'VIEW_VENDOR',
    'CREATE_VENDOR',
    'UPDATE_VENDOR',
    'LIST_VENDOR_RATE',
    'VIEW_VENDOR_RATE',
  )
  getHighestVendorProductRate(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: VendorProductHighestRateQueryDto,
  ) {
    return this.vendorRatesService.getHighestRateForProductUtility(productId, {
      date: query.date,
      vendorId: query.vendorId,
      locationId: query.locationId,
    });
  }

  // ─── Lightweight list utilities (no pagination) ────────────────────

  /**
   * All clients for dropdown (default ACTIVE).
   * Query: `search`, `status`, `category` (COMPANY | TRANSPORTER | BROKER).
   * Returns id, label, companyName, email, status, category.
   */
  @Get('clients/list')
  @RequirePermissions(
    'LIST_CLIENT',
    'VIEW_CLIENT',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_BILTY',
    'UPDATE_BILTY',
    'LIST_BILTY',
    'VIEW_BILTY',
    'CREATE_BILTY_FREIGHT',
    'UPDATE_BILTY_FREIGHT',
    'LIST_BILTY_FREIGHT',
    'VIEW_BILTY_FREIGHT',
  )
  listAllClients(@Query() query: ClientListUtilityQueryDto) {
    return this.clientsService.listUtility({
      search: query.search,
      status: query.status,
      category: query.category,
    });
  }

  /**
   * All drivers for dropdown (default ACTIVE).
   * Optional `vehicleId` → only drivers ASSIGNED to that vehicle.
   * Returns id, name, userCode, phone, driverType, licenseType, employeerType, status.
   */
  @Get('drivers/list')
  @RequirePermissions(
    'LIST_DRIVER',
    'VIEW_DRIVER',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_TRIP',
    'VIEW_TRIP',
  )
  listAllDrivers(@Query() query: DriverListUtilityQueryDto) {
    return this.driversService.listUtility({
      search: query.search,
      status: query.status,
      employeerType: query.employeerType,
      vehicleId: query.vehicleId,
    });
  }

  /**
   * Pickup locations for a specific client (default ACTIVE).
   */
  @Get('clients/:clientId/pickup-locations')
  @RequirePermissions(
    'LIST_CLIENT',
    'VIEW_CLIENT',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_TRIP',
    'VIEW_TRIP',
  )
  listClientPickupLocations(
    @Param('clientId', ParseUUIDPipe) clientId: string,
    @Query() query: ClientLocationsUtilityQueryDto,
  ) {
    return this.clientsService.listPickupLocationsUtility(clientId, {
      search: query.search,
      status: query.status,
    });
  }

  /**
   * Dropoff locations for a specific client (default ACTIVE).
   */
  @Get('clients/:clientId/dropoff-locations')
  @RequirePermissions(
    'LIST_CLIENT',
    'VIEW_CLIENT',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_TRIP',
    'VIEW_TRIP',
  )
  listClientDropoffLocations(
    @Param('clientId', ParseUUIDPipe) clientId: string,
    @Query() query: ClientLocationsUtilityQueryDto,
  ) {
    return this.clientsService.listDropoffLocationsUtility(clientId, {
      search: query.search,
      status: query.status,
    });
  }

  /**
   * Short bilty list for trip load pickers / connected forms.
   * Supports loadType, unassigned (+ tripId edit exception), vehicle/driver/type filters.
   */
  @Get('biltys/list')
  @RequirePermissions(
    'LIST_BILTY',
    'VIEW_BILTY',
    'CREATE_TRIP',
    'UPDATE_TRIP',
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_BILTY',
    'UPDATE_BILTY',
  )
  listBiltys(@Query() query: BiltyListUtilityQueryDto) {
    return this.biltysService.listUtility({
      search: query.search,
      status: query.status,
      clientId: query.clientId,
      brokerId: query.brokerId,
      transporterId: query.transporterId,
      loadType: query.loadType,
      unassigned: query.unassigned,
      tripId: query.tripId,
      driverId: query.driverId,
      vehicleId: query.vehicleId,
      vehicleRegNo: query.vehicleRegNo,
      vehicleTypeId: query.vehicleTypeId,
      vehicleSizeId: query.vehicleSizeId,
      vehicleCapacityId: query.vehicleCapacityId,
      limit: query.limit,
    });
  }

  /**
   * Distinct vehicle regs used on biltys (fleet link or free-text plate).
   * Use for bilty list vehicle filter dropdown.
   */
  @Get('bilty-vehicles')
  @RequirePermissions(
    'LIST_BILTY',
    'VIEW_BILTY',
    'CREATE_BILTY',
    'UPDATE_BILTY',
    'LIST_TRIP',
    'VIEW_TRIP',
    'CREATE_TRIP',
    'UPDATE_TRIP',
  )
  listBiltyVehicles(@Query() query: BiltyVehiclesUtilityQueryDto) {
    return this.biltysService.listBiltyVehiclesUtility({
      search: query.search,
    });
  }

  /**
   * Trip list for connected forms.
   * Full trip + vehicle/drivers/loads; expense rows replaced by totalExpenseAmount.
   * All query params optional. No pagination.
   */
  @Get('trips/list')
  @RequirePermissions('LIST_TRIP', 'VIEW_TRIP', 'CREATE_TRIP', 'UPDATE_TRIP')
  listTrips(@Query() query: TripListUtilityQueryDto) {
    return this.tripsService.listUtility({
      search: query.search,
      clientId: query.clientId,
      tripStatus: query.tripStatus,
      vehicleId: query.vehicleId,
      isDCLoad: query.isDCLoad,
      startDate: query.startDate,
      endDate: query.endDate,
    });
  }

  /**
   * Client invoice list for connected forms (default PENDING).
   * Returns id, invoiceNumber, invoiceDate, status, netAmount, client.
   */
  @Get('client-invoices/list')
  @RequirePermissions(
    'LIST_CLIENT_INVOICE',
    'VIEW_CLIENT_INVOICE',
    'CREATE_CLIENT_INVOICE',
    'UPDATE_CLIENT_INVOICE',
  )
  listClientInvoices(@Query() query: ClientInvoiceListUtilityQueryDto) {
    return this.clientInvoicesService.listUtility({
      search: query.search,
      clientId: query.clientId,
      invoiceStatus: query.invoiceStatus,
    });
  }

  /**
   * Maintenance stock products for stock-issue / adjust forms (default in-stock only).
   * Returns id (=productId), label, quantities.
   */
  @Get('maintenance-stock-products/list')
  @RequirePermissions(
    'LIST_MAINTENANCE_INVENTORY',
    'VIEW_MAINTENANCE_INVENTORY',
    'CREATE_MAINTENANCE_STOCK_ISSUE',
    'UPDATE_MAINTENANCE_STOCK_ISSUE',
    'ADJUST_MAINTENANCE_INVENTORY',
  )
  listMaintenanceStockProducts(
    @Query() query: MaintenanceStockProductUtilityQueryDto,
  ) {
    return this.maintenanceInventoryService.listStockProductsUtility({
      search: query.search,
      inStockOnly: query.inStockOnly,
    });
  }

  /**
   * Maintenance batches for a product (cascade after stock-product pick).
   * Ordered by system setting batchPickingMethod (FIFO/LIFO/MANUAL).
   * Returns suggestedBatchId when FIFO/LIFO.
   */
  @Get('maintenance-batches/list')
  @RequirePermissions(
    'LIST_MAINTENANCE_INVENTORY',
    'VIEW_MAINTENANCE_INVENTORY',
    'CREATE_MAINTENANCE_STOCK_ISSUE',
    'UPDATE_MAINTENANCE_STOCK_ISSUE',
    'ADJUST_MAINTENANCE_INVENTORY',
  )
  listMaintenanceBatches(@Query() query: MaintenanceBatchUtilityQueryDto) {
    return this.maintenanceInventoryService.listBatchesUtility({
      productId: query.productId,
      search: query.search,
      status: query.status,
      inStockOnly: query.inStockOnly,
    });
  }
}
