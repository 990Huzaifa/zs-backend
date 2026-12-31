import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { State } from './state.entity';
import { VendorLocation } from './vendor/vendor.entity';
import {
  Client,
  ClientDropoffLocation,
  ClientPickupLocation,
} from './client.entity';

@Entity({ name: 'cities' })
export class City {
  @PrimaryGeneratedColumn()
  id: string;

  @Column()
  stateId: string;

  @ManyToOne(() => State, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stateId' })
  state: State;

  @Column({ length: 150 })
  name: string;

  @Column({ length: 20, nullable: true })
  code: string;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => VendorLocation, (location) => location.city)
  vendorLocations: VendorLocation[];

  @OneToMany(() => Client, (client) => client.city)
  clients: Client[];

  @OneToMany(
    () => ClientPickupLocation,
    (clientPickupLocation) => clientPickupLocation.city,
  )
  clientPickupLocations: ClientPickupLocation[];

  @OneToMany(
    () => ClientDropoffLocation,
    (clientDropoffLocation) => clientDropoffLocation.city,
  )
  clientDropoffLocations: ClientDropoffLocation[];
}
