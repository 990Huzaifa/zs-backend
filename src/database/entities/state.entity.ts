import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Country } from './country.entity';
import { City } from './city.entity';
import { VendorLocation } from './vendor/vendor.entity';

@Entity({ name: 'states' })
export class State {
  @PrimaryGeneratedColumn()
  id: string;

  @Column()
  countryId: string;

  @ManyToOne(() => Country, (country) => country.states, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'countryId' })
  country: Country;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  code: string | null;

  @Column({ default: true })
  isActive: boolean;

  @OneToMany(() => City, (city) => city.state)
  cities: City[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => VendorLocation, (location) => location.state)
  vendorLocations: VendorLocation[];
}
