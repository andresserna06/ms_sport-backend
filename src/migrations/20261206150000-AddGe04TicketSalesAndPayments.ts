import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGe04TicketSalesAndPayments20261206150000
  implements MigrationInterface
{
  name = 'AddGe04TicketSalesAndPayments20261206150000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.migrateMatches(queryRunner);
    await this.migrateTickets(queryRunner);
  }

  private async migrateMatches(queryRunner: QueryRunner): Promise<void> {
    const hasSalesEnabled = await queryRunner.hasColumn(
      'matches',
      'ticket_sales_enabled',
    );
    if (!hasSalesEnabled) {
      await queryRunner.query(
        `ALTER TABLE \`matches\` ADD \`ticket_sales_enabled\` tinyint NOT NULL DEFAULT 0`,
      );
    }
  }

  private async migrateTickets(queryRunner: QueryRunner): Promise<void> {
    const hasStatus = await queryRunner.hasColumn('tickets', 'status');
    if (!hasStatus) {
      await queryRunner.query(
        `ALTER TABLE \`tickets\` ADD \`status\` enum('PENDING','PAID','REJECTED','FAILED') NULL`,
      );
      await queryRunner.query(
        `UPDATE \`tickets\` SET \`status\` = 'PAID' WHERE \`status\` IS NULL`,
      );
      await queryRunner.query(
        `ALTER TABLE \`tickets\` MODIFY \`status\` enum('PENDING','PAID','REJECTED','FAILED') NOT NULL DEFAULT 'PENDING'`,
      );
    }

    const hasFanPaymentMethodId = await queryRunner.hasColumn(
      'tickets',
      'fan_payment_method_id',
    );
    if (!hasFanPaymentMethodId) {
      await queryRunner.query(
        `ALTER TABLE \`tickets\` ADD \`fan_payment_method_id\` int NULL`,
      );
    }

    const hasPaymentGateway = await queryRunner.hasColumn(
      'tickets',
      'payment_gateway',
    );
    if (!hasPaymentGateway) {
      await queryRunner.query(
        `ALTER TABLE \`tickets\` ADD \`payment_gateway\` varchar(30) NULL`,
      );
    }

    const hasPaymentReference = await queryRunner.hasColumn(
      'tickets',
      'payment_reference',
    );
    if (!hasPaymentReference) {
      await queryRunner.query(
        `ALTER TABLE \`tickets\` ADD \`payment_reference\` varchar(100) NULL`,
      );
    }

    const hasPaidAt = await queryRunner.hasColumn('tickets', 'paid_at');
    if (!hasPaidAt) {
      await queryRunner.query(
        `ALTER TABLE \`tickets\` ADD \`paid_at\` datetime NULL`,
      );
    }

    const hasPaymentResponseCode = await queryRunner.hasColumn(
      'tickets',
      'payment_response_code',
    );
    if (!hasPaymentResponseCode) {
      await queryRunner.query(
        `ALTER TABLE \`tickets\` ADD \`payment_response_code\` varchar(50) NULL`,
      );
    }

    const table = await queryRunner.getTable('tickets');
    const fanPaymentMethodIndex = table?.indices.find(
      (index) => index.name === 'IDX_tickets_fan_payment_method_id',
    );
    if (!fanPaymentMethodIndex) {
      await queryRunner.query(
        `CREATE INDEX \`IDX_tickets_fan_payment_method_id\` ON \`tickets\` (\`fan_payment_method_id\`)`,
      );
    }

    const refreshedTable = await queryRunner.getTable('tickets');
    const paymentReferenceIndex = refreshedTable?.indices.find(
      (index) => index.name === 'UQ_tickets_payment_reference',
    );
    if (!paymentReferenceIndex) {
      await queryRunner.query(
        `CREATE UNIQUE INDEX \`UQ_tickets_payment_reference\` ON \`tickets\` (\`payment_reference\`)`,
      );
    }

    const tableAfterIndexes = await queryRunner.getTable('tickets');
    const fanPaymentMethodFk = tableAfterIndexes?.foreignKeys.find(
      (foreignKey) => foreignKey.name === 'FK_tickets_fan_payment_method',
    );
    if (!fanPaymentMethodFk) {
      await queryRunner.query(
        `ALTER TABLE \`tickets\` ADD CONSTRAINT \`FK_tickets_fan_payment_method\` FOREIGN KEY (\`fan_payment_method_id\`) REFERENCES \`fan_payment_methods\`(\`id\`) ON DELETE RESTRICT ON UPDATE RESTRICT`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('tickets');
    const fanPaymentMethodFk = table?.foreignKeys.find(
      (foreignKey) => foreignKey.name === 'FK_tickets_fan_payment_method',
    );
    if (fanPaymentMethodFk) {
      await queryRunner.query(
        `ALTER TABLE \`tickets\` DROP FOREIGN KEY \`FK_tickets_fan_payment_method\``,
      );
    }

    const tableAfterFk = await queryRunner.getTable('tickets');
    const paymentReferenceIndex = tableAfterFk?.indices.find(
      (index) => index.name === 'UQ_tickets_payment_reference',
    );
    if (paymentReferenceIndex) {
      await queryRunner.query(
        `DROP INDEX \`UQ_tickets_payment_reference\` ON \`tickets\``,
      );
    }

    const tableAfterRefIndex = await queryRunner.getTable('tickets');
    const fanPaymentMethodIndex = tableAfterRefIndex?.indices.find(
      (index) => index.name === 'IDX_tickets_fan_payment_method_id',
    );
    if (fanPaymentMethodIndex) {
      await queryRunner.query(
        `DROP INDEX \`IDX_tickets_fan_payment_method_id\` ON \`tickets\``,
      );
    }

    for (const column of [
      'payment_response_code',
      'paid_at',
      'payment_reference',
      'payment_gateway',
      'fan_payment_method_id',
      'status',
    ]) {
      const hasColumn = await queryRunner.hasColumn('tickets', column);
      if (hasColumn) {
        await queryRunner.query(
          `ALTER TABLE \`tickets\` DROP COLUMN \`${column}\``,
        );
      }
    }

    const hasSalesEnabled = await queryRunner.hasColumn(
      'matches',
      'ticket_sales_enabled',
    );
    if (hasSalesEnabled) {
      await queryRunner.query(
        `ALTER TABLE \`matches\` DROP COLUMN \`ticket_sales_enabled\``,
      );
    }
  }
}
