import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * vendor_invoices.createdBy — required user uuid of the invoice creator.
 * Table is expected to be empty, so the column is added as NOT NULL.
 */
export class VendorInvoiceCreatedBy1791540000001 implements MigrationInterface {
  name = 'VendorInvoiceCreatedBy1791540000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "vendor_invoices"
        ADD COLUMN IF NOT EXISTS "createdBy" uuid NOT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "vendor_invoices"
        DROP CONSTRAINT IF EXISTS "FK_vendor_invoices_createdBy"
    `);

    await queryRunner.query(`
      ALTER TABLE "vendor_invoices"
        ADD CONSTRAINT "FK_vendor_invoices_createdBy"
        FOREIGN KEY ("createdBy") REFERENCES "users"("id")
        ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_vendor_invoices_createdBy"
        ON "vendor_invoices" ("createdBy")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_vendor_invoices_createdBy"
    `);

    await queryRunner.query(`
      ALTER TABLE "vendor_invoices"
        DROP CONSTRAINT IF EXISTS "FK_vendor_invoices_createdBy"
    `);

    await queryRunner.query(`
      ALTER TABLE "vendor_invoices"
        DROP COLUMN IF EXISTS "createdBy"
    `);
  }
}
