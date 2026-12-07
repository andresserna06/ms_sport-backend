import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEpaycoConfirmationFields20261207120000 implements MigrationInterface {
  name = 'AddEpaycoConfirmationFields20261207120000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const columns: Array<{ name: string; sql: string }> = [
      { name: 'epayco_ref_payco', sql: "`epayco_ref_payco` varchar(50) NULL" },
      { name: 'payment_transaction_id', sql: "`payment_transaction_id` varchar(100) NULL" },
      { name: 'payment_confirmed_by_epayco', sql: "`payment_confirmed_by_epayco` tinyint NOT NULL DEFAULT 0" },
      { name: 'payment_confirmed_at', sql: "`payment_confirmed_at` datetime NULL" },
    ];

    for (const column of columns) {
      const exists = await queryRunner.hasColumn('tickets', column.name);
      if (!exists) {
        await queryRunner.query(`ALTER TABLE \`tickets\` ADD ${column.sql}`);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const name of ['payment_confirmed_at', 'payment_confirmed_by_epayco', 'payment_transaction_id', 'epayco_ref_payco']) {
      const exists = await queryRunner.hasColumn('tickets', name);
      if (exists) {
        await queryRunner.query(`ALTER TABLE \`tickets\` DROP COLUMN \`${name}\``);
      }
    }
  }
}
