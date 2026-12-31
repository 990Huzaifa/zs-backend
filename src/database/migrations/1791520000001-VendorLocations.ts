import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Move vendor address/geo fields into vendor_locations (one or more per vendor).
 * Existing vendor rows are copied as the first location.
 */
export class VendorLocations1791520000001 implements MigrationInterface {
  name = 'VendorLocations1791520000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasLocationsTable = await queryRunner.hasTable('vendor_locations');
    if (!hasLocationsTable) {
      await queryRunner.query(`
        CREATE TABLE "vendor_locations" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "vendorId" uuid NOT NULL,
          "address" character varying,
          "stateId" integer NOT NULL,
          "cityId" integer NOT NULL,
          "zipCode" character varying,
          "lat" character varying,
          "lng" character varying,
          "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
          "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
          CONSTRAINT "PK_vendor_locations" PRIMARY KEY ("id")
        )
      `);
      await queryRunner.query(
        `ALTER TABLE "vendor_locations" ADD CONSTRAINT "FK_vendor_locations_vendorId" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendor_locations" ADD CONSTRAINT "FK_vendor_locations_stateId" FOREIGN KEY ("stateId") REFERENCES "states"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendor_locations" ADD CONSTRAINT "FK_vendor_locations_cityId" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
      );
      await queryRunner.query(
        `CREATE INDEX "IDX_vendor_locations_vendorId" ON "vendor_locations" ("vendorId")`,
      );
    }

    const hasVendorStateId = await queryRunner.hasColumn('vendors', 'stateId');
    if (hasVendorStateId) {
      await queryRunner.query(`
        INSERT INTO "vendor_locations" (
          "vendorId", "address", "stateId", "cityId", "zipCode", "lat", "lng", "createdAt", "updatedAt"
        )
        SELECT
          v."id",
          v."address",
          v."stateId",
          v."cityId",
          v."zipCode",
          v."lat",
          v."lng",
          v."createdAt",
          v."updatedAt"
        FROM "vendors" v
        WHERE v."stateId" IS NOT NULL
          AND v."cityId" IS NOT NULL
          AND NOT EXISTS (
            SELECT 1
            FROM "vendor_locations" loc
            WHERE loc."vendorId" = v."id"
          )
      `);

      await queryRunner.query(
        `ALTER TABLE "vendors" DROP CONSTRAINT IF EXISTS "FK_36f5bc4e81cc0bf030b5aa96906"`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendors" DROP CONSTRAINT IF EXISTS "FK_25e77d61452c70b0cdbde0076f0"`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendors" DROP COLUMN IF EXISTS "address"`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendors" DROP COLUMN IF EXISTS "stateId"`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendors" DROP COLUMN IF EXISTS "cityId"`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendors" DROP COLUMN IF EXISTS "zipCode"`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendors" DROP COLUMN IF EXISTS "lat"`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendors" DROP COLUMN IF EXISTS "lng"`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasVendorStateId = await queryRunner.hasColumn('vendors', 'stateId');
    if (!hasVendorStateId) {
      await queryRunner.query(
        `ALTER TABLE "vendors" ADD "address" character varying`,
      );
      await queryRunner.query(`ALTER TABLE "vendors" ADD "stateId" integer`);
      await queryRunner.query(`ALTER TABLE "vendors" ADD "cityId" integer`);
      await queryRunner.query(
        `ALTER TABLE "vendors" ADD "zipCode" character varying`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendors" ADD "lat" character varying`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendors" ADD "lng" character varying`,
      );
    }

    const hasLocationsTable = await queryRunner.hasTable('vendor_locations');
    if (hasLocationsTable) {
      await queryRunner.query(`
        UPDATE "vendors" v
        SET
          "address" = loc."address",
          "stateId" = loc."stateId",
          "cityId" = loc."cityId",
          "zipCode" = loc."zipCode",
          "lat" = loc."lat",
          "lng" = loc."lng"
        FROM (
          SELECT DISTINCT ON ("vendorId")
            "vendorId", "address", "stateId", "cityId", "zipCode", "lat", "lng"
          FROM "vendor_locations"
          ORDER BY "vendorId", "createdAt" ASC, "id" ASC
        ) loc
        WHERE v."id" = loc."vendorId"
      `);
    }

    await queryRunner.query(
      `ALTER TABLE "vendors" ALTER COLUMN "stateId" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendors" ALTER COLUMN "cityId" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendors" DROP CONSTRAINT IF EXISTS "FK_36f5bc4e81cc0bf030b5aa96906"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendors" DROP CONSTRAINT IF EXISTS "FK_25e77d61452c70b0cdbde0076f0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendors" ADD CONSTRAINT "FK_36f5bc4e81cc0bf030b5aa96906" FOREIGN KEY ("stateId") REFERENCES "states"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendors" ADD CONSTRAINT "FK_25e77d61452c70b0cdbde0076f0" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    if (hasLocationsTable) {
      await queryRunner.query(
        `ALTER TABLE "vendor_locations" DROP CONSTRAINT IF EXISTS "FK_vendor_locations_cityId"`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendor_locations" DROP CONSTRAINT IF EXISTS "FK_vendor_locations_stateId"`,
      );
      await queryRunner.query(
        `ALTER TABLE "vendor_locations" DROP CONSTRAINT IF EXISTS "FK_vendor_locations_vendorId"`,
      );
      await queryRunner.query(
        `DROP INDEX IF EXISTS "IDX_vendor_locations_vendorId"`,
      );
      await queryRunner.query(`DROP TABLE IF EXISTS "vendor_locations"`);
    }
  }
}
