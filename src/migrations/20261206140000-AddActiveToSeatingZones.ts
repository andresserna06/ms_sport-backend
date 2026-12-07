import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddActiveToSeatingZones20261206140000
  implements MigrationInterface
{
  name = 'AddActiveToSeatingZones20261206140000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasActive = await queryRunner.hasColumn('seating_zones', 'active');
    if (!hasActive) {
      await queryRunner.query(
        `ALTER TABLE \`seating_zones\` ADD \`active\` tinyint NOT NULL DEFAULT 1`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasActive = await queryRunner.hasColumn('seating_zones', 'active');
    if (hasActive) {
      await queryRunner.query(
        `ALTER TABLE \`seating_zones\` DROP COLUMN \`active\``,
      );
    }
  }
}
