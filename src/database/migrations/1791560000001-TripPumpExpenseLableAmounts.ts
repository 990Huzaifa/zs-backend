import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Pump vouchers can store multiple label+amount lines.
 * Adds jsonb `lableAmounts` and copies existing `lable` / cash into that
 * new column only — existing `lable` and `amount` values are left untouched.
 */
export class TripPumpExpenseLableAmounts1791560000001
  implements MigrationInterface
{
  name = 'TripPumpExpenseLableAmounts1791560000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "trip_pump_expenses"
        ADD COLUMN IF NOT EXISTS "lableAmounts" jsonb
    `);

    await queryRunner.query(`
      UPDATE "trip_pump_expenses"
      SET "lableAmounts" = jsonb_build_array(
        jsonb_build_object(
          'lable', btrim("lable"),
          'amount', COALESCE("cashAmount", 0)
        )
      )
      WHERE ("lableAmounts" IS NULL OR "lableAmounts" = 'null'::jsonb)
        AND "lable" IS NOT NULL
        AND btrim("lable") <> ''
    `);

    await queryRunner.query(`
      UPDATE "trip_pump_expenses"
      SET "lableAmounts" = jsonb_build_array(
        jsonb_build_object(
          'lable', 'Cash',
          'amount', "cashAmount"
        )
      )
      WHERE ("lableAmounts" IS NULL OR "lableAmounts" = 'null'::jsonb)
        AND ("lable" IS NULL OR btrim("lable") = '')
        AND COALESCE("cashAmount", 0) > 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "trip_pump_expenses"
        DROP COLUMN IF EXISTS "lableAmounts"
    `);
  }
}
