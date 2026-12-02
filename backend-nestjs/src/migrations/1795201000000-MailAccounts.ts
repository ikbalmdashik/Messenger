import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Split "user" into a mail account (email + password,
 * the login) and chat profiles (the existing `users`
 * rows, unchanged IDs, so every chat stays intact).
 *
 * Each existing email becomes one mail account; its
 * user(s) become that account's chat profile(s).
 * Everyone is signed out once.
 */
export class MailAccounts1795201000000 implements MigrationInterface {
    name = 'MailAccounts1795201000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "mail_accounts" (
                "accountId" SERIAL NOT NULL,
                "email" character varying(320) NOT NULL,
                "password" character varying,
                "isEmailVerified" boolean NOT NULL DEFAULT false,
                "lastProfileId" integer,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_mail_accounts_email" UNIQUE ("email"),
                CONSTRAINT "PK_mail_accounts_accountId" PRIMARY KEY ("accountId")
            )
        `);

        // One account per email (lowercased). Its oldest
        // user decides the password / verified state.
        await queryRunner.query(`
            INSERT INTO "mail_accounts" ("email", "password", "isEmailVerified", "lastProfileId")
            SELECT DISTINCT ON (lower(trim("email")))
                lower(trim("email")), "password", "isEmailVerified", "userId"
            FROM "users"
            ORDER BY lower(trim("email")), "userId"
        `);

        // Chat profiles -> their mail account.
        await queryRunner.query(`ALTER TABLE "users" ADD "accountId" integer`);
        await queryRunner.query(`
            UPDATE "users" u SET "accountId" = a."accountId"
            FROM "mail_accounts" a
            WHERE a."email" = lower(trim(u."email"))
        `);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "accountId" SET NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_users_account" ON "users" ("accountId")`);
        await queryRunner.query(`
            ALTER TABLE "users" ADD CONSTRAINT "FK_users_account"
            FOREIGN KEY ("accountId") REFERENCES "mail_accounts"("accountId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        // The "verified" badge follows the account.
        await queryRunner.query(`
            UPDATE "users" u SET "isEmailVerified" = a."isEmailVerified"
            FROM "mail_accounts" a WHERE a."accountId" = u."accountId"
        `);

        // Sessions belong to an account; userId is the
        // chat profile in use. Everyone signs in again.
        await queryRunner.query(`DELETE FROM "user_sessions"`);
        await queryRunner.query(`ALTER TABLE "user_sessions" DROP CONSTRAINT IF EXISTS "FK_55fa4db8406ed66bc7044328427"`);
        await queryRunner.query(`ALTER TABLE "user_sessions" ADD "accountId" integer NOT NULL`);
        await queryRunner.query(`ALTER TABLE "user_sessions" ALTER COLUMN "userId" DROP NOT NULL`);
        await queryRunner.query(`
            ALTER TABLE "user_sessions" ADD CONSTRAINT "FK_user_sessions_account"
            FOREIGN KEY ("accountId") REFERENCES "mail_accounts"("accountId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "user_sessions" ADD CONSTRAINT "FK_user_sessions_user"
            FOREIGN KEY ("userId") REFERENCES "users"("userId") ON DELETE SET NULL ON UPDATE NO ACTION
        `);
        await queryRunner.query(`CREATE INDEX "IDX_user_sessions_account" ON "user_sessions" ("accountId")`);
        await queryRunner.query(`CREATE INDEX "IDX_user_sessions_user" ON "user_sessions" ("userId")`);

        // Links / one-time tokens: per account. Old ones are void.
        await queryRunner.query(`DELETE FROM "auth_tokens"`);
        await queryRunner.query(`ALTER TABLE "auth_tokens" ADD "accountId" integer`);
        await queryRunner.query(`ALTER TABLE "auth_tokens" ADD "email" character varying(320)`);
        await queryRunner.query(`ALTER TABLE "auth_tokens" ALTER COLUMN "userId" DROP NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_auth_tokens_account" ON "auth_tokens" ("accountId")`);

        // Verification codes: per account.
        await queryRunner.query(`DELETE FROM "auth_otps"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_USER_OTP_LOOKUP"`);
        await queryRunner.query(`ALTER TABLE "auth_otps" DROP CONSTRAINT IF EXISTS "FK_a55bbdc21152fbc055cde340454"`);
        await queryRunner.query(`ALTER TABLE "auth_otps" RENAME COLUMN "userId" TO "accountId"`);
        await queryRunner.query(`
            ALTER TABLE "auth_otps" ADD CONSTRAINT "FK_auth_otps_account"
            FOREIGN KEY ("accountId") REFERENCES "mail_accounts"("accountId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_ACCOUNT_OTP_LOOKUP" ON "auth_otps" ("accountId", "usedFor", "isUsed", "expiresAt")
        `);

        // Unfinished sign-up links (replaced by account setup links).
        await queryRunner.query(`DROP TABLE IF EXISTS "signup_tokens"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_ACCOUNT_OTP_LOOKUP"`);
        await queryRunner.query(`ALTER TABLE "auth_otps" DROP CONSTRAINT "FK_auth_otps_account"`);
        await queryRunner.query(`DELETE FROM "auth_otps"`);
        await queryRunner.query(`ALTER TABLE "auth_otps" RENAME COLUMN "accountId" TO "userId"`);
        await queryRunner.query(`
            ALTER TABLE "auth_otps" ADD CONSTRAINT "FK_a55bbdc21152fbc055cde340454"
            FOREIGN KEY ("userId") REFERENCES "users"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`CREATE INDEX "IDX_USER_OTP_LOOKUP" ON "auth_otps" ("userId", "usedFor", "isUsed", "expiresAt")`);

        await queryRunner.query(`DELETE FROM "auth_tokens"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_auth_tokens_account"`);
        await queryRunner.query(`ALTER TABLE "auth_tokens" DROP COLUMN "email"`);
        await queryRunner.query(`ALTER TABLE "auth_tokens" DROP COLUMN "accountId"`);
        await queryRunner.query(`ALTER TABLE "auth_tokens" ALTER COLUMN "userId" SET NOT NULL`);

        await queryRunner.query(`DELETE FROM "user_sessions"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_user_sessions_user"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_user_sessions_account"`);
        await queryRunner.query(`ALTER TABLE "user_sessions" DROP CONSTRAINT "FK_user_sessions_user"`);
        await queryRunner.query(`ALTER TABLE "user_sessions" DROP CONSTRAINT "FK_user_sessions_account"`);
        await queryRunner.query(`ALTER TABLE "user_sessions" DROP COLUMN "accountId"`);
        await queryRunner.query(`ALTER TABLE "user_sessions" ALTER COLUMN "userId" SET NOT NULL`);
        await queryRunner.query(`
            ALTER TABLE "user_sessions" ADD CONSTRAINT "FK_55fa4db8406ed66bc7044328427"
            FOREIGN KEY ("userId") REFERENCES "users"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);

        await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "FK_users_account"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_users_account"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "accountId"`);
        await queryRunner.query(`DROP TABLE "mail_accounts"`);
    }

}
