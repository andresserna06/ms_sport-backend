import { MigrationInterface, QueryRunner } from 'typeorm';

// HU-GC-11 + GE-04: bets are paid through the payment gateway (ePayco).
// Existing bets keep their status and stay unpaid (paid_at NULL).
export class AddBetPaymentFields1796900000000 implements MigrationInterface {
  name = 'AddBetPaymentFields1796900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `bets` ' +
        "MODIFY `status` enum('AWAITING_PAYMENT','PAYMENT_FAILED','PENDING','WON','LOST','VOID','CANCELLED') NOT NULL DEFAULT 'PENDING', " +
        'ADD `fan_email` varchar(255) NULL, ' +
        'ADD `payment_gateway` varchar(20) NULL, ' +
        'ADD `payment_reference` varchar(100) NULL, ' +
        'ADD `epayco_ref_payco` varchar(100) NULL, ' +
        'ADD `payment_transaction_id` varchar(100) NULL, ' +
        'ADD `paid_at` datetime(6) NULL, ' +
        'ADD `pending_amount` decimal(10,2) NULL, ' +
        'ADD `pending_fan_payment_method_id` int NULL, ' +
        'ADD `adjustment_reference` varchar(100) NULL, ' +
        'ADD `refunded_amount` decimal(12,2) NOT NULL DEFAULT 0, ' +
        'ADD UNIQUE INDEX `UQ_bets_payment_reference` (`payment_reference`), ' +
        'ADD UNIQUE INDEX `UQ_bets_adjustment_reference` (`adjustment_reference`)',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "UPDATE `bets` SET `status` = 'CANCELLED' WHERE `status` IN ('AWAITING_PAYMENT','PAYMENT_FAILED')",
    );
    await queryRunner.query(
      'ALTER TABLE `bets` ' +
        'DROP INDEX `UQ_bets_adjustment_reference`, ' +
        'DROP INDEX `UQ_bets_payment_reference`, ' +
        'DROP COLUMN `refunded_amount`, ' +
        'DROP COLUMN `adjustment_reference`, ' +
        'DROP COLUMN `pending_fan_payment_method_id`, ' +
        'DROP COLUMN `pending_amount`, ' +
        'DROP COLUMN `paid_at`, ' +
        'DROP COLUMN `payment_transaction_id`, ' +
        'DROP COLUMN `epayco_ref_payco`, ' +
        'DROP COLUMN `payment_reference`, ' +
        'DROP COLUMN `payment_gateway`, ' +
        'DROP COLUMN `fan_email`, ' +
        "MODIFY `status` enum('PENDING','WON','LOST','VOID','CANCELLED') NOT NULL DEFAULT 'PENDING'",
    );
  }
}
