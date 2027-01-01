import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { City } from '../city.entity';
import { State } from '../state.entity';
import {
  PurchaseQuotation,
  PurchaseQuotationItem,
} from '../maintenance/purchase-quotation.entity';
import { VendorInvoice } from './vendor-invoice.entity';

export enum VendorStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  PENDING = 'PENDING',
  BLOCKED = 'BLOCKED',
}

export enum RateStatus {
  SCHEDULED = 'SCHEDULED',
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

export enum VendorTaxStatus {
  ACTIVE = 'ACTIVE',
  NON_ACTIVE = 'NON_ACTIVE',
}

@Entity('vendor_categories')
export class VendorCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  slug: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Vendor, (vendor) => vendor.vendorCategory)
  vendors: Vendor[];
}

@Entity('vendors')
export class Vendor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  vendorCategoryId: string;

  @ManyToOne(() => VendorCategory, (vendorCategory) => vendorCategory.vendors, {
    nullable: false,
  })
  @JoinColumn({ name: 'vendorCategoryId' })
  vendorCategory: VendorCategory;

  @Column({ type: 'varchar', nullable: true })
  joiningDate?: Date | null;

  @Column()
  ownerName: string;

  @Column({ type: 'varchar', nullable: true })
  vendorName?: string | null;

  @Column({ type: 'varchar', unique: true, nullable: true })
  email?: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone?: string | null;

  @Column({ type: 'varchar', nullable: true })
  altPhone?: string | null;

  @Column({
    type: 'enum',
    enum: VendorTaxStatus,
    default: VendorTaxStatus.NON_ACTIVE,
  })
  taxStatus: VendorTaxStatus;

  @Column({ type: 'enum', enum: VendorStatus, default: VendorStatus.PENDING })
  status: VendorStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => VendorRate, (rate) => rate.vendor)
  rates: VendorRate[];

  @OneToMany(() => VendorContact, (contact) => contact.vendor)
  contacts: VendorContact[];

  @OneToMany(() => VendorBank, (bank) => bank.vendor)
  banks: VendorBank[];

  @OneToMany(
    () => PurchaseQuotation,
    (purchaseQuotation) => purchaseQuotation.vendor,
  )
  purchaseQuotations: PurchaseQuotation[];

  @OneToMany(() => VendorInvoice, (invoice) => invoice.vendor)
  invoices: VendorInvoice[];

  @OneToMany(() => VendorLocation, (location) => location.vendor)
  locations: VendorLocation[];

  /** Flattened from the primary location for list/detail/print compatibility. */
  address?: string | null;
  stateId?: number | null;
  cityId?: number | null;
  zipCode?: string | null;
  lat?: string | null;
  lng?: string | null;
  state?: State;
  city?: City;
}

@Entity('vendor_locations')
export class VendorLocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  vendorId: string;

  @ManyToOne(() => Vendor, (vendor) => vendor.locations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'vendorId' })
  vendor: Vendor;

  @Column({ type: 'varchar', nullable: true })
  address?: string | null;

  @Column({ type: 'int' })
  stateId: number;

  @ManyToOne(() => State, (state) => state.vendorLocations, { nullable: false })
  @JoinColumn({ name: 'stateId' })
  state: State;

  @Column({ type: 'int' })
  cityId: number;

  @ManyToOne(() => City, (city) => city.vendorLocations, { nullable: false })
  @JoinColumn({ name: 'cityId' })
  city: City;

  @Column({ type: 'varchar', nullable: true })
  zipCode?: string | null;

  @Column({ type: 'varchar', nullable: true })
  lat?: string | null;

  @Column({ type: 'varchar', nullable: true })
  lng?: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => VendorRate, (rate) => rate.location)
  rates: VendorRate[];
}

@Entity('vendor_banks')
export class VendorBank {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  vendorId: string;

  @ManyToOne(() => Vendor, (vendor) => vendor.banks, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'vendorId' })
  vendor: Vendor;

  @Column({ type: 'varchar', nullable: true })
  bankName?: string | null;

  @Column({ type: 'varchar', nullable: true })
  accountHolderName?: string | null;

  @Column({ type: 'varchar', nullable: true })
  bankAccountNumber?: string | null;

  @Column({ type: 'varchar', nullable: true })
  bankIbanNumber?: string | null;

  @Column({ type: 'varchar', nullable: true })
  bankSwiftCode?: string | null;

  @Column({ type: 'varchar', nullable: true })
  bankRoutingNumber?: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('vendor_contacts')
export class VendorContact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  vendorId: string;

  @ManyToOne(() => Vendor, (vendor) => vendor.contacts, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'vendorId' })
  vendor: Vendor;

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

@Entity('vendor_products')
export class VendorProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => VendorRate, (rate) => rate.product)
  rates: VendorRate[];

  @OneToMany(() => PurchaseQuotationItem, (item) => item.product)
  purchaseQuotationItems: PurchaseQuotationItem[];
}

@Entity('vendor_rates')
export class VendorRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  vendorId: string;

  @ManyToOne(() => Vendor, (vendor) => vendor.rates, { nullable: false })
  @JoinColumn({ name: 'vendorId' })
  vendor: Vendor;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => VendorProduct, (product) => product.rates, {
    nullable: false,
  })
  @JoinColumn({ name: 'productId' })
  product: VendorProduct;

  @Column({ type: 'uuid', nullable: true })
  locationId?: string | null;

  @ManyToOne(() => VendorLocation, (location) => location.rates, {
    nullable: true,
  })
  @JoinColumn({ name: 'locationId' })
  location?: VendorLocation | null;

  @Column({ type: 'varchar', nullable: true })
  locationName?: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  price: string;

  @Column({ type: 'date' })
  effectiveFromDate: string;

  @Column({ type: 'enum', enum: RateStatus, default: RateStatus.SCHEDULED })
  status: RateStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => VendorRateLog, (log) => log.vendorRate)
  logs: VendorRateLog[];
}

@Entity('vendor_rate_logs')
export class VendorRateLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  vendorRateId: string;

  @ManyToOne(() => VendorRate, (rate) => rate.logs, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'vendorRateId' })
  vendorRate: VendorRate;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  previousPrice?: string | null;

  @Column({ type: 'varchar', nullable: true })
  effectiveFromDate?: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
