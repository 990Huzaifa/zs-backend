import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Store the selected vendor location on trip gas-station expenses.
 * Existing rows are backfilled from each vendor's oldest location.
 */
export class TripPumpExpenseVendorLocation1791530000001 implements MigrationInterface {
  name = 'TripPumpExpenseVendorLocation1791530000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "trip_pump_expenses"
        ADD COLUMN IF NOT EXISTS "vendorLocationId" uuid
    `);

    const hasLocations = await queryRunner.hasTable('vendor_locations');
    if (hasLocations) {
      await queryRunner.query(`
        UPDATE "trip_pump_expenses" AS expense
        SET "vendorLocationId" = loc.id
        FROM (
          SELECT DISTINCT ON ("vendorId")
            id,
            "vendorId"
          FROM "vendor_locations"
          ORDER BY "vendorId", "createdAt" ASC, id ASC
        ) AS loc
        WHERE expense."vendorId" = loc."vendorId"
          AND expense."vendorLocationId" IS NULL
      `);
    }

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_trip_pump_expenses_vendorLocationId"
        ON "trip_pump_expenses" ("vendorLocationId")
    `);

    const hasFk = (await queryRunner.query(`
      SELECT 1
      FROM information_schema.table_constraints
      WHERE table_name = 'trip_pump_expenses'
        AND constraint_name = 'FK_trip_pump_expenses_vendorLocationId'
      LIMIT 1
    `)) as unknown[];
    if (!hasFk.length) {
      await queryRunner.query(`
        ALTER TABLE "trip_pump_expenses"
          ADD CONSTRAINT "FK_trip_pump_expenses_vendorLocationId"
          FOREIGN KEY ("vendorLocationId")
          REFERENCES "vendor_locations"("id")
          ON DELETE RESTRICT
          ON UPDATE NO ACTION
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "trip_pump_expenses"
        DROP CONSTRAINT IF EXISTS "FK_trip_pump_expenses_vendorLocationId"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_trip_pump_expenses_vendorLocationId"
    `);
    await queryRunner.query(`
      ALTER TABLE "trip_pump_expenses"
        DROP COLUMN IF EXISTS "vendorLocationId"
    `);
  }
}
