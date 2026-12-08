import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey, TableIndex } from 'typeorm';

export class UpdateSpatialPositionsForTracking20261207181000 implements MigrationInterface {
  name = 'UpdateSpatialPositionsForTracking20261207181000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('spatial_positions');
    if (!table) return;

    if (!table.findColumnByName('match_id')) {
      await queryRunner.addColumn(
        'spatial_positions',
        new TableColumn({
          name: 'match_id',
          type: 'int',
          isNullable: true,
        }),
      );

      await queryRunner.query(
        'UPDATE `spatial_positions` sp INNER JOIN `balls` b ON b.`id` = sp.`ball_id` SET sp.`match_id` = b.`match_id` WHERE sp.`match_id` IS NULL',
      );
      await queryRunner.query(
        'DELETE FROM `spatial_positions` WHERE `match_id` IS NULL',
      );
      await queryRunner.query(
        'ALTER TABLE `spatial_positions` MODIFY COLUMN `match_id` INT NOT NULL',
      );

      await queryRunner.createIndex(
        'spatial_positions',
        new TableIndex({
          name: 'IDX_spatial_positions_match_id',
          columnNames: ['match_id'],
        }),
      );

      await queryRunner.createForeignKey(
        'spatial_positions',
        new TableForeignKey({
          name: 'FK_spatial_positions_match',
          columnNames: ['match_id'],
          referencedTableName: 'matches',
          referencedColumnNames: ['id'],
          onDelete: 'RESTRICT',
          onUpdate: 'RESTRICT',
        }),
      );
    }

    if (!table.findColumnByName('target_type')) {
      await queryRunner.addColumn(
        'spatial_positions',
        new TableColumn({
          name: 'target_type',
          type: 'enum',
          enum: ['PLAYER', 'BALL'],
          default: "'PLAYER'",
          isNullable: false,
        }),
      );
    }

    await queryRunner.query(
      'ALTER TABLE `spatial_positions` MODIFY COLUMN `ball_id` INT NULL',
    );
    await queryRunner.query(
      'ALTER TABLE `spatial_positions` MODIFY COLUMN `player_id` INT NULL',
    );
  }

  public async down(): Promise<void> {}
}
