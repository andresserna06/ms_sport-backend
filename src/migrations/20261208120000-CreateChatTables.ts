import { MigrationInterface, QueryRunner } from 'typeorm';

// HU-GH-01: private chat between two users (conversations and messages).
export class CreateChatTables20261208120000 implements MigrationInterface {
  name = 'CreateChatTables20261208120000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE `conversations` (' +
        '`id` int NOT NULL AUTO_INCREMENT, ' +
        '`user_one_id` int NOT NULL, ' +
        '`user_two_id` int NOT NULL, ' +
        '`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
        '`last_message_at` datetime(6) NULL, ' +
        'UNIQUE INDEX `UQ_conversations_users` (`user_one_id`, `user_two_id`), ' +
        'INDEX `IDX_conversations_user_two_id` (`user_two_id`), ' +
        'CONSTRAINT `CHK_conversations_ordered_users` CHECK (`user_one_id` < `user_two_id`), ' +
        'PRIMARY KEY (`id`)' +
        ') ENGINE=InnoDB',
    );

    await queryRunner.query(
      'CREATE TABLE `messages` (' +
        '`id` int NOT NULL AUTO_INCREMENT, ' +
        '`conversation_id` int NOT NULL, ' +
        '`sender_user_id` int NOT NULL, ' +
        '`content` varchar(1000) NOT NULL, ' +
        '`sent_at` datetime(6) NOT NULL, ' +
        'INDEX `IDX_messages_conversation_sent_at` (`conversation_id`, `sent_at`), ' +
        'PRIMARY KEY (`id`), ' +
        'CONSTRAINT `FK_messages_conversation` FOREIGN KEY (`conversation_id`) ' +
        'REFERENCES `conversations` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT' +
        ') ENGINE=InnoDB',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `messages`');
    await queryRunner.query('DROP TABLE `conversations`');
  }
}
