import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Vendor rates are scoped by vendor + product + vendor location.
 * Existing rows are backfilled from each vendor's oldest location.
 */
export class VendorRateLocationId1791550000001 implements MigrationInterface {
  name = 'VendorRateLocationId1791550000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "vendor_rates"
        ADD COLUMN IF NOT EXISTS "locationId" uuid
    `);

    const hasLocations = await queryRunner.hasTable('vendor_locations');
    if (hasLocations) {
      await queryRunner.query(`
        UPDATE "vendor_rates" AS rate
        SET "locationId" = loc.id
        FROM (
          SELECT DISTINCT ON ("vendorId")
            id,
            "vendorId"
          FROM "vendor_locations"
          ORDER BY "vendorId", "createdAt" ASC, id ASC
        ) AS loc
        WHERE rate."vendorId" = loc."vendorId"
          AND rate."locationId" IS NULL
      `);
    }

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_vendor_rates_locationId"
        ON "vendor_rates" ("locationId")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vendor_rates_vendor_product_location"
        ON "vendor_rates" ("vendorId", "productId", "locationId")
        WHERE "locationId" IS NOT NULL
    `);

    const hasFk = (await queryRunner.query(`
      SELECT 1
      FROM information_schema.table_constraints
      WHERE table_name = 'vendor_rates'
        AND constraint_name = 'FK_vendor_rates_locationId'
      LIMIT 1
    `)) as unknown[];
    if (!hasFk.length) {
      await queryRunner.query(`
        ALTER TABLE "vendor_rates"
          ADD CONSTRAINT "FK_vendor_rates_locationId"
          FOREIGN KEY ("locationId")
          REFERENCES "vendor_locations"("id")
          ON DELETE RESTRICT
          ON UPDATE NO ACTION
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "vendor_rates"
        DROP CONSTRAINT IF EXISTS "FK_vendor_rates_locationId"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_vendor_rates_vendor_product_location"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_vendor_rates_locationId"
    `);
    await queryRunner.query(`
      ALTER TABLE "vendor_rates"
        DROP COLUMN IF EXISTS "locationId"
    `);
  }
}
