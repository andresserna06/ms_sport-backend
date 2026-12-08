import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGc10FanPaymentMethodFields20261206120000
  implements MigrationInterface
{
  name = 'AddGc10FanPaymentMethodFields20261206120000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.migrateFanPaymentMethods(queryRunner);
    await this.migratePaymentMethods(queryRunner);
  }

  private async migrateFanPaymentMethods(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const hasReference = await queryRunner.hasColumn(
      'fan_payment_methods',
      'reference',
    );
    if (!hasReference) {
      await queryRunner.query(
        `ALTER TABLE \`fan_payment_methods\` ADD \`reference\` varchar(120) NULL`,
      );
      await queryRunner.query(
        `UPDATE \`fan_payment_methods\` SET \`reference\` = CONCAT('LEGACY-', \`id\`) WHERE \`reference\` IS NULL OR \`reference\` = ''`,
      );
      await queryRunner.query(
        `ALTER TABLE \`fan_payment_methods\` MODIFY \`reference\` varchar(120) NOT NULL`,
      );
    }

    const hasActive = await queryRunner.hasColumn(
      'fan_payment_methods',
      'active',
    );
    if (!hasActive) {
      await queryRunner.query(
        `ALTER TABLE \`fan_payment_methods\` ADD \`active\` tinyint NOT NULL DEFAULT 1`,
      );
    }

    const table = await queryRunner.getTable('fan_payment_methods');
    const oldUnique = table?.indices.find(
      (index) => index.name === 'UQ_fan_payment_methods_fan_method',
    );
    if (oldUnique) {
      const fanForeignKey = table?.foreignKeys.find(
        (foreignKey) => foreignKey.name === 'FK_fan_payment_methods_fan',
      );
      if (fanForeignKey) {
        await queryRunner.query(
          `ALTER TABLE \`fan_payment_methods\` DROP FOREIGN KEY \`FK_fan_payment_methods_fan\``,
        );
      }

      await queryRunner.query(
        `DROP INDEX \`UQ_fan_payment_methods_fan_method\` ON \`fan_payment_methods\``,
      );

      const tableAfterDrop = await queryRunner.getTable('fan_payment_methods');
      const newUnique = tableAfterDrop?.indices.find(
        (index) =>
          index.name === 'UQ_fan_payment_methods_fan_method_reference',
      );
      if (!newUnique) {
        await queryRunner.query(
          `CREATE UNIQUE INDEX \`UQ_fan_payment_methods_fan_method_reference\` ON \`fan_payment_methods\` (\`fan_id\`, \`payment_method_id\`, \`reference\`)`,
        );
      }

      const tableAfterIndex = await queryRunner.getTable('fan_payment_methods');
      const restoredFanForeignKey = tableAfterIndex?.foreignKeys.find(
        (foreignKey) => foreignKey.name === 'FK_fan_payment_methods_fan',
      );
      if (!restoredFanForeignKey) {
        await queryRunner.query(
          `ALTER TABLE \`fan_payment_methods\` ADD CONSTRAINT \`FK_fan_payment_methods_fan\` FOREIGN KEY (\`fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE RESTRICT ON UPDATE RESTRICT`,
        );
      }
    } else {
      const refreshedTable = await queryRunner.getTable('fan_payment_methods');
      const newUnique = refreshedTable?.indices.find(
        (index) =>
          index.name === 'UQ_fan_payment_methods_fan_method_reference',
      );
      if (!newUnique) {
        await queryRunner.query(
          `CREATE UNIQUE INDEX \`UQ_fan_payment_methods_fan_method_reference\` ON \`fan_payment_methods\` (\`fan_id\`, \`payment_method_id\`, \`reference\`)`,
        );
      }
    }
  }

  private async migratePaymentMethods(queryRunner: QueryRunner): Promise<void> {
    const hasType = await queryRunner.hasColumn('payment_methods', 'type');
    if (!hasType) {
      await queryRunner.query(
        `ALTER TABLE \`payment_methods\` ADD \`type\` enum('CARD','PSE') NULL`,
      );
    }

    const hasName = await queryRunner.hasColumn('payment_methods', 'name');
    if (hasName) {
      await queryRunner.query(
        `UPDATE \`payment_methods\` SET \`type\` = 'CARD' WHERE \`type\` IS NULL AND UPPER(TRIM(\`name\`)) = 'CARD'`,
      );
      await queryRunner.query(
        `UPDATE \`payment_methods\` SET \`type\` = 'PSE' WHERE \`type\` IS NULL AND UPPER(TRIM(\`name\`)) = 'PSE'`,
      );
    }

    // While the legacy `name` column still exists it is NOT NULL (and unique),
    // so the catalog rows must fill it too; otherwise an empty table fails with
    // "Field 'name' doesn't have a default value".
    for (const type of ['CARD', 'PSE']) {
      await queryRunner.query(
        hasName
          ? `INSERT INTO \`payment_methods\` (\`name\`, \`type\`)
             SELECT ?, ?
             WHERE NOT EXISTS (
               SELECT 1 FROM \`payment_methods\` WHERE \`type\` = ?
             )`
          : `INSERT INTO \`payment_methods\` (\`type\`)
             SELECT ?
             WHERE NOT EXISTS (
               SELECT 1 FROM \`payment_methods\` WHERE \`type\` = ?
             )`,
        hasName ? [type, type, type] : [type, type],
      );
    }

    const pending = (await queryRunner.query(
      `SELECT \`id\`, \`type\` FROM \`payment_methods\` WHERE \`type\` IS NULL`,
    )) as Array<{ id: number; type: string | null }>;
    if (pending.length > 0) {
      throw new Error(
        `Cannot backfill payment_methods.type for rows: ${JSON.stringify(pending)}. Set type to CARD or PSE before rerunning.`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE \`payment_methods\` MODIFY \`type\` enum('CARD','PSE') NOT NULL`,
    );

    const table = await queryRunner.getTable('payment_methods');
    const nameIndex = table?.indices.find(
      (index) => index.name === 'UQ_payment_methods_name',
    );
    if (nameIndex) {
      await queryRunner.query(
        `DROP INDEX \`UQ_payment_methods_name\` ON \`payment_methods\``,
      );
    }

    const refreshedTable = await queryRunner.getTable('payment_methods');
    const typeIndex = refreshedTable?.indices.find(
      (index) => index.name === 'UQ_payment_methods_type',
    );
    if (!typeIndex) {
      await queryRunner.query(
        `CREATE UNIQUE INDEX \`UQ_payment_methods_type\` ON \`payment_methods\` (\`type\`)`,
      );
    }

    const hasNameColumn = await queryRunner.hasColumn('payment_methods', 'name');
    if (hasNameColumn) {
      await queryRunner.query(
        `ALTER TABLE \`payment_methods\` DROP COLUMN \`name\``,
      );
    }

    const hasActiveColumn = await queryRunner.hasColumn(
      'payment_methods',
      'active',
    );
    if (hasActiveColumn) {
      await queryRunner.query(
        `ALTER TABLE \`payment_methods\` DROP COLUMN \`active\``,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasType = await queryRunner.hasColumn('payment_methods', 'type');
    if (!hasType) return;

    const hasName = await queryRunner.hasColumn('payment_methods', 'name');
    if (!hasName) {
      await queryRunner.query(
        `ALTER TABLE \`payment_methods\` ADD \`name\` varchar(60) NULL`,
      );
    }
    const hasActive = await queryRunner.hasColumn('payment_methods', 'active');
    if (!hasActive) {
      await queryRunner.query(
        `ALTER TABLE \`payment_methods\` ADD \`active\` tinyint NOT NULL DEFAULT 1`,
      );
    }

    await queryRunner.query(
      `UPDATE \`payment_methods\` SET \`name\` = \`type\` WHERE \`name\` IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`payment_methods\` MODIFY \`name\` varchar(60) NOT NULL`,
    );

    const table = await queryRunner.getTable('payment_methods');
    const typeIndex = table?.indices.find(
      (index) => index.name === 'UQ_payment_methods_type',
    );
    if (typeIndex) {
      await queryRunner.query(
        `DROP INDEX \`UQ_payment_methods_type\` ON \`payment_methods\``,
      );
    }
    const refreshedTable = await queryRunner.getTable('payment_methods');
    const nameIndex = refreshedTable?.indices.find(
      (index) => index.name === 'UQ_payment_methods_name',
    );
    if (!nameIndex) {
      await queryRunner.query(
        `CREATE UNIQUE INDEX \`UQ_payment_methods_name\` ON \`payment_methods\` (\`name\`)`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE \`payment_methods\` DROP COLUMN \`type\``,
    );

    const fpmTable = await queryRunner.getTable('fan_payment_methods');
    const newUnique = fpmTable?.indices.find(
      (index) => index.name === 'UQ_fan_payment_methods_fan_method_reference',
    );
    if (newUnique) {
      const fanForeignKey = fpmTable?.foreignKeys.find(
        (foreignKey) => foreignKey.name === 'FK_fan_payment_methods_fan',
      );
      if (fanForeignKey) {
        await queryRunner.query(
          `ALTER TABLE \`fan_payment_methods\` DROP FOREIGN KEY \`FK_fan_payment_methods_fan\``,
        );
      }
      await queryRunner.query(
        `DROP INDEX \`UQ_fan_payment_methods_fan_method_reference\` ON \`fan_payment_methods\``,
      );
      await queryRunner.query(
        `CREATE UNIQUE INDEX \`UQ_fan_payment_methods_fan_method\` ON \`fan_payment_methods\` (\`fan_id\`, \`payment_method_id\`)`,
      );
      const tableAfterIndex = await queryRunner.getTable('fan_payment_methods');
      const restoredFanForeignKey = tableAfterIndex?.foreignKeys.find(
        (foreignKey) => foreignKey.name === 'FK_fan_payment_methods_fan',
      );
      if (!restoredFanForeignKey) {
        await queryRunner.query(
          `ALTER TABLE \`fan_payment_methods\` ADD CONSTRAINT \`FK_fan_payment_methods_fan\` FOREIGN KEY (\`fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE RESTRICT ON UPDATE RESTRICT`,
        );
      }
    }

    const hasReference = await queryRunner.hasColumn(
      'fan_payment_methods',
      'reference',
    );
    if (hasReference) {
      await queryRunner.query(
        `ALTER TABLE \`fan_payment_methods\` DROP COLUMN \`reference\``,
      );
    }
    const hasFanActive = await queryRunner.hasColumn(
      'fan_payment_methods',
      'active',
    );
    if (hasFanActive) {
      await queryRunner.query(
        `ALTER TABLE \`fan_payment_methods\` DROP COLUMN \`active\``,
      );
    }
  }
}
