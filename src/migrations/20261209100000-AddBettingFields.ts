import { MigrationInterface, QueryRunner } from 'typeorm';

// HU-GC-11: match odds and the betting fields of a bet.
// Bets created with the previous basic CRUD have no selection or odds: they are
// kept as VOID (refunded, odds 1.00), as decided in the spec (P11).
export class AddBettingFields20261209100000 implements MigrationInterface {
  name = 'AddBettingFields20261209100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE `match_odds` (' +
        '`id` int NOT NULL AUTO_INCREMENT, ' +
        '`match_id` int NOT NULL, ' +
        '`home_win_odds` decimal(6,2) NOT NULL, ' +
        '`draw_odds` decimal(6,2) NULL, ' +
        '`away_win_odds` decimal(6,2) NOT NULL, ' +
        '`betting_open` tinyint NOT NULL DEFAULT 0, ' +
        '`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
        '`updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
        'UNIQUE INDEX `REL_match_odds_match_id` (`match_id`), ' +
        'CONSTRAINT `CHK_match_odds_home` CHECK (`home_win_odds` > 1), ' +
        'CONSTRAINT `CHK_match_odds_draw` CHECK (`draw_odds` IS NULL OR `draw_odds` > 1), ' +
        'CONSTRAINT `CHK_match_odds_away` CHECK (`away_win_odds` > 1), ' +
        'PRIMARY KEY (`id`), ' +
        'CONSTRAINT `FK_match_odds_match` FOREIGN KEY (`match_id`) ' +
        'REFERENCES `matches` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT' +
        ') ENGINE=InnoDB',
    );

    await queryRunner.query(
      'ALTER TABLE `bets` ' +
        "ADD `selection` enum('HOME_WIN','DRAW','AWAY_WIN') NULL, " +
        'ADD `odds` decimal(6,2) NULL, ' +
        "ADD `status` enum('PENDING','WON','LOST','VOID','CANCELLED') NOT NULL DEFAULT 'PENDING', " +
        'ADD `payout_amount` decimal(12,2) NULL, ' +
        'ADD `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
        'ADD `cancelled_at` datetime(6) NULL, ' +
        'ADD `settled_at` datetime(6) NULL',
    );

    // Legacy bets (P11): VOID with the amount refunded.
    await queryRunner.query(
      'UPDATE `bets` SET ' +
        "`selection` = 'HOME_WIN', `odds` = 1.00, `status` = 'VOID', " +
        '`payout_amount` = `amount`, `settled_at` = `placed_at` ' +
        'WHERE `selection` IS NULL',
    );

    await queryRunner.query(
      'ALTER TABLE `bets` ' +
        "MODIFY `selection` enum('HOME_WIN','DRAW','AWAY_WIN') NOT NULL, " +
        'MODIFY `odds` decimal(6,2) NOT NULL, ' +
        'ADD INDEX `IDX_bets_match_id_status` (`match_id`, `status`)',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `bets` ' +
        'DROP INDEX `IDX_bets_match_id_status`, ' +
        'DROP COLUMN `settled_at`, ' +
        'DROP COLUMN `cancelled_at`, ' +
        'DROP COLUMN `updated_at`, ' +
        'DROP COLUMN `payout_amount`, ' +
        'DROP COLUMN `status`, ' +
        'DROP COLUMN `odds`, ' +
        'DROP COLUMN `selection`',
    );
    await queryRunner.query('DROP TABLE `match_odds`');
  }
}
