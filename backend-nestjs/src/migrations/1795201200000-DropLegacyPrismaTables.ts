import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Leftovers from an earlier Prisma version of the
 * app: empty and unused (TypeORM uses users /
 * chat_messages).
 */
export class DropLegacyPrismaTables1795201200000 implements MigrationInterface {
    name = 'DropLegacyPrismaTables1795201200000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "Chats"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "User"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "_prisma_migrations"`);
    }

    public async down(): Promise<void> {
        // Not restorable: the tables were empty and unused.
    }

}
