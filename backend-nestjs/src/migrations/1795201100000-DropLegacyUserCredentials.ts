import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Email and password now live on mail_accounts.
 * Also drops a duplicate index on users.publicId
 * (its UNIQUE constraint already indexes it).
 */
export class DropLegacyUserCredentials1795201100000 implements MigrationInterface {
    name = 'DropLegacyUserCredentials1795201100000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "email"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "password"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_9099c98f00a1b5aca6b8f7f04a"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE INDEX "IDX_9099c98f00a1b5aca6b8f7f04a" ON "users" ("publicId")`);
        await queryRunner.query(`ALTER TABLE "users" ADD "password" character varying`);
        await queryRunner.query(`ALTER TABLE "users" ADD "email" character varying`);
        // Restore from the owning account.
        await queryRunner.query(`
            UPDATE "users" u SET "email" = a."email", "password" = COALESCE(a."password", '')
            FROM "mail_accounts" a WHERE a."accountId" = u."accountId"
        `);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "password" SET NOT NULL`);
    }

}
