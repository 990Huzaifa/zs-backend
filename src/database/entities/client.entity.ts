import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  RelationId,
  UpdateDateColumn,
} from 'typeorm';
import { TaxRule } from './tax-rule.entity';
import { City } from './city.entity';
import { Warehouse } from './warehousing/warehouse.entity';
import { VehicleCapacity, VehicleSize, VehicleType } from './vehicle.entity';
import { VendorProduct } from './vendor/vendor.entity';
import { ClientInvoice } from './client-invoice.entity';

export enum ClientStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export enum ClientDocType {
  NTN = 'NTN',
  SALES_TAX_CERTIFICATE = 'SALES_TAX_CERTIFICATE',
  AGREEMENT = 'AGREEMENT',
  OTHER = 'OTHER',
}

export enum ClientCategory {
  COMPANY = 'COMPANY',
  TRANSPORTER = 'TRANSPORTER',
  BROKER = 'BROKER',
}

/** One withheld option selected for a specific sale tax rule on the client. */
export type ClientWithHeldTaxRate = {
  saleTaxTypeId: string;
  percent: string;
};

@Entity('clients')
export class Client {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  joiningDate?: Date | null;

  @Column({ type: 'int', nullable: true })
  paymentClearingDays?: number | null;

  @Column({
    type: 'enum',
    enum: ClientCategory,
    default: ClientCategory.COMPANY,
  })
  category: ClientCategory;

  @Column()
  companyName: string;

  @Column()
  companyAddress: string;

  @Column()
  postalCode: string;

  @Column({ type: 'int' })
  cityId: number;

  @ManyToOne(() => City, (city) => city.clients, { nullable: false })
  @JoinColumn({ name: 'cityId' })
  city: City;

  @Column({ type: 'varchar', unique: true, nullable: true })
  email?: string | null;

  @Column({ type: 'varchar', unique: true, nullable: true })
  ntn?: string | null;

  @Column({ type: 'varchar', unique: true, nullable: true })
  saleTaxNo?: string | null;

  @Column({ type: 'varchar', nullable: true })
  ptclNo?: string | null;

  @Column({
    type: 'enum',
    enum: ClientStatus,
    default: ClientStatus.ACTIVE,
  })
  status: ClientStatus;

  /** Linked tax rules (sale tax types). IDs also available via `saleTaxTypeIds`. */
  @ManyToMany(() => TaxRule, (taxRule) => taxRule.clients)
  @JoinTable({
    name: 'client_sale_tax_types',
    joinColumn: {
      name: 'clientId',
      referencedColumnName: 'id',
    },
    inverseJoinColumn: {
      name: 'taxRuleId',
      referencedColumnName: 'id',
    },
  })
  saleTaxTypes: TaxRule[];

  @RelationId((client: Client) => client.saleTaxTypes)
  saleTaxTypeIds: string[];

  /**
   * Withheld percent chosen per selected sale tax (1:1 with sale taxes that have options).
   * Each entry must match an option from that sale tax rule's `withHeldtaxRate`.
   */
  @Column({ type: 'jsonb', nullable: true })
  withHeldtaxRate?: ClientWithHeldTaxRate[] | null;

  /** Linked withholding tax rules. IDs also available via `withHoldingTaxTypeIds`. */
  @ManyToMany(() => TaxRule, (taxRule) => taxRule.withHoldingTaxClients)
  @JoinTable({
    name: 'client_with_holding_tax_types',
    joinColumn: {
      name: 'clientId',
      referencedColumnName: 'id',
    },
    inverseJoinColumn: {
      name: 'taxRuleId',
      referencedColumnName: 'id',
    },
  })
  withHoldingTaxTypes?: TaxRule[];

  @RelationId((client: Client) => client.withHoldingTaxTypes)
  withHoldingTaxTypeIds?: string[];

  //  tax status: true means included, false means excluded
  @Column({ default: false })
  saleTaxStatus: boolean;

  //  tax status: true means included, false means excluded
  @Column({ default: false })
  withHoldingTaxStatus: boolean;

  //  warehouse owner: true means warehouse owner, false means not warehouse owner. he owns the warehouse.
  @Column({ default: false })
  isWarehouseOwner: boolean;

  @OneToMany(() => Warehouse, (warehouse) => warehouse.client)
  warehouses: Warehouse[];

  @OneToMany(() => ClientContact, (clientContact) => clientContact.client)
  contacts: ClientContact[];

  @OneToMany(
    () => ClientPickupLocation,
    (clientPickupLocation) => clientPickupLocation.client,
  )
  pickupLocations: ClientPickupLocation[];

  @OneToMany(
    () => ClientDropoffLocation,
    (clientDropoffLocation) => clientDropoffLocation.client,
  )
  dropoffLocations: ClientDropoffLocation[];

  @OneToMany(() => ClientDocument, (doc) => doc.client)
  documents: ClientDocument[];

  @OneToMany(() => ClientInvoice, (invoice) => invoice.client)
  invoices: ClientInvoice[];

  @OneToMany(() => ClientBudget, (budget) => budget.client)
  budgets: ClientBudget[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('client_contacts')
export class ClientContact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  clientId: string;

  @ManyToOne(() => Client, (client) => client.contacts, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'clientId' })
  client: Client;

  @Column()
  name: string;

  @Column()
  designation: string;

  @Column({ type: 'varchar', nullable: true })
  address: string | null;

  /** Unique per client when set (not globally) */
  @Column({ type: 'varchar', nullable: true })
  email: string | null;

  @Column()
  phone: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('client_pickup_locations')
export class ClientPickupLocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  clientId: string;

  @ManyToOne(() => Client, (client) => client.pickupLocations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'clientId' })
  client: Client;

  @Column()
  name: string;

  @Column()
  address: string;

  /** Geo city — same integer PK as `clients.cityId` / `cities.id`. */
  @Column({ type: 'int', nullable: true })
  cityId?: number | null;

  @ManyToOne(() => City, (city) => city.clientPickupLocations, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'cityId' })
  city?: City | null;

  @Column({ type: 'varchar', nullable: true })
  lat: string | null;

  @Column({ type: 'varchar', nullable: true })
  lng: string | null;

  @Column({ type: 'varchar', nullable: true })
  contactPersonName?: string | null;

  @Column({ type: 'varchar', nullable: true })
  contactPersonPhone?: string | null;

  @Column({ type: 'enum', enum: ClientStatus, default: ClientStatus.ACTIVE })
  status: ClientStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Warehouse, (warehouse) => warehouse.pickupLocation)
  warehouses: Warehouse[];
}

@Entity('client_dropoff_locations')
export class ClientDropoffLocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  clientId: string;

  @ManyToOne(() => Client, (client) => client.dropoffLocations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'clientId' })
  client: Client;

  @Column()
  name: string;

  @Column()
  address: string;

  /** Geo city — same integer PK as `clients.cityId` / `cities.id`. */
  @Column({ type: 'int', nullable: true })
  cityId?: number | null;

  @ManyToOne(() => City, (city) => city.clientDropoffLocations, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'cityId' })
  city?: City | null;

  @Column({ type: 'varchar', nullable: true })
  lat: string | null;

  @Column({ type: 'varchar', nullable: true })
  lng: string | null;

  @Column({ type: 'varchar', nullable: true })
  contactPersonName?: string | null;

  @Column({ type: 'varchar', nullable: true })
  contactPersonPhone?: string | null;

  @Column({ type: 'enum', enum: ClientStatus, default: ClientStatus.ACTIVE })
  status: ClientStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('client_documents')
export class ClientDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  clientId: string;

  @ManyToOne(() => Client, (client) => client.documents, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'clientId' })
  client: Client;

  @Column({ type: 'varchar', nullable: true })
  name?: string | null;

  @Column({
    type: 'enum',
    enum: ClientDocType,
  })
  docType: ClientDocType;

  /** S3 object key */
  @Column({ type: 'varchar', nullable: true })
  file?: string | null;

  @Column({ type: 'date', nullable: true })
  validity?: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('client_rates')
export class ClientRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  clientId: string;

  @ManyToOne(() => Client, (client) => client.id, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'clientId' })
  client: Client;

  // vehicle type + size or capacity (based on type measurement)
  @Column({ type: 'uuid' })
  vehicleTypeId: string;

  @ManyToOne(() => VehicleType, (vehicleType) => vehicleType.id, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'vehicleTypeId' })
  vehicleType: VehicleType;

  @Column({ type: 'uuid', nullable: true })
  vehicleSizeId?: string | null;

  @ManyToOne(() => VehicleSize, (vehicleSize) => vehicleSize.id, {
    onDelete: 'RESTRICT',
    nullable: true,
  })
  @JoinColumn({ name: 'vehicleSizeId' })
  vehicleSize?: VehicleSize | null;

  @Column({ type: 'uuid', nullable: true })
  vehicleCapacityId?: string | null;

  @ManyToOne(() => VehicleCapacity, (vehicleCapacity) => vehicleCapacity.id, {
    onDelete: 'RESTRICT',
    nullable: true,
  })
  @JoinColumn({ name: 'vehicleCapacityId' })
  vehicleCapacity?: VehicleCapacity | null;

  // route details means pickup and dropoff locations
  @Column({ type: 'uuid' })
  pickupLocationId: string;

  @ManyToOne(
    () => ClientPickupLocation,
    (pickupLocation) => pickupLocation.id,
    {
      onDelete: 'RESTRICT',
    },
  )
  @JoinColumn({ name: 'pickupLocationId' })
  pickupLocation: ClientPickupLocation;

  @Column({ type: 'uuid' })
  dropoffLocationId: string;

  @ManyToOne(
    () => ClientDropoffLocation,
    (dropoffLocation) => dropoffLocation.id,
    {
      onDelete: 'RESTRICT',
    },
  )
  @JoinColumn({ name: 'dropoffLocationId' })
  dropoffLocation: ClientDropoffLocation;

  // pricing details

  @Column({ type: 'uuid' })
  vendorProductId: string;

  @ManyToOne(() => VendorProduct, (vendorProduct) => vendorProduct.id, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'vendorProductId' })
  vendorProduct: VendorProduct;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  fuelRate: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  freightRate: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  fixedRate: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  variableRate: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  fixedRatePercentage: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  variableRatePercentage: string;

  @Column({ type: 'date', nullable: true })
  effectiveFromDate?: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ClientRateLog, (log) => log.clientRate)
  logs: ClientRateLog[];
}

@Entity('client_rate_logs')
export class ClientRateLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  clientRateId: string;

  @ManyToOne(() => ClientRate, (clientRate) => clientRate.logs, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'clientRateId' })
  clientRate: ClientRate;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  previousPrice?: string | null;

  @Column({ type: 'date', nullable: true })
  effectiveFromDate?: Date | null;

  @Column({ type: 'date', nullable: true })
  effectiveToDate?: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/** One pickup → dropoff leg on a client trip expense budget. */
export type ClientBudgetRoute = {
  pickupLocationId: string;
  dropoffLocationId: string;
};

/**
 * Client trip expense budget (Route & fuel + other trip expenses).
 * Multiple rows allowed for the same client + vehicle type/size/capacity.
 */
@Entity('client_budgets')
export class ClientBudget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  clientId: string;

  @ManyToOne(() => Client, (client) => client.budgets, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'clientId' })
  client: Client;

  /** Optional vehicle scope (UI: “Add another vehicle size”). */
  @Column({ type: 'uuid', nullable: true })
  vehicleTypeId?: string | null;

  @ManyToOne(() => VehicleType, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'vehicleTypeId' })
  vehicleType?: VehicleType | null;

  @Column({ type: 'uuid', nullable: true })
  vehicleSizeId?: string | null;

  @ManyToOne(() => VehicleSize, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'vehicleSizeId' })
  vehicleSize?: VehicleSize | null;

  @Column({ type: 'uuid', nullable: true })
  vehicleCapacityId?: string | null;

  @ManyToOne(() => VehicleCapacity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'vehicleCapacityId' })
  vehicleCapacity?: VehicleCapacity | null;

  // ── Route & fuel ──────────────────────────────────────────

  /** Ordered pickup/dropoff pairs. */
  @Column({ type: 'jsonb', nullable: true })
  routes?: ClientBudgetRoute[] | null;

  @Column({ type: 'decimal', precision: 12, scale: 3, nullable: true })
  oneSideTotalKm?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 3, nullable: true })
  returnKm?: string | null;

  /** When true, return KM matches one-side total. */
  @Column({ type: 'boolean', default: false })
  includeReturn: boolean;

  @Column({ type: 'decimal', precision: 12, scale: 3, nullable: true })
  allowExcessKm?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 3, nullable: true })
  totalKm?: string | null;

  /** KM per 1 liter. */
  @Column({ type: 'decimal', precision: 12, scale: 3, nullable: true })
  perLtrKmAverage?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 3, nullable: true })
  fuelLtr?: string | null;

  @Column({ type: 'varchar', nullable: true })
  description?: string | null;

  // ── Other trip expenses ───────────────────────────────────

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  loadingUnloading?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  foodPerDay?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  noOfDays?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  totalFoodCash?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  tollTaxPerStation?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  totalTollTaxStations?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  totalTollTax?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  policeChallan?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  challan?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  greasingAirCheckup?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  vehicleService?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  tyrePunctureEtc?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  maintenance?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  other?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  total?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  driverReward?: string | null;

  @Column({ type: 'varchar', nullable: true })
  driverRewardCondition?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  finalTotal?: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
