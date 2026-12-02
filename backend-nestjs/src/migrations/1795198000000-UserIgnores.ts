import { MigrationInterface, QueryRunner } from "typeorm";

export class UserIgnores1795198000000 implements MigrationInterface {
    name = 'UserIgnores1795198000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "user_ignores" (
                "id" SERIAL NOT NULL,
                "ignorerId" integer NOT NULL,
                "ignoredId" integer NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_user_ignores_pair" UNIQUE ("ignorerId", "ignoredId"),
                CONSTRAINT "PK_user_ignores_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_user_ignores_ignored" ON "user_ignores" ("ignoredId")
        `);
        await queryRunner.query(`
            ALTER TABLE "user_ignores"
            ADD CONSTRAINT "FK_user_ignores_ignorer" FOREIGN KEY ("ignorerId")
            REFERENCES "users"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "user_ignores"
            ADD CONSTRAINT "FK_user_ignores_ignored" FOREIGN KEY ("ignoredId")
            REFERENCES "users"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "chat_messages"
            ADD "isIgnored" boolean NOT NULL DEFAULT false
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "chat_messages" DROP COLUMN "isIgnored"`);
        await queryRunner.query(`ALTER TABLE "user_ignores" DROP CONSTRAINT "FK_user_ignores_ignored"`);
        await queryRunner.query(`ALTER TABLE "user_ignores" DROP CONSTRAINT "FK_user_ignores_ignorer"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_user_ignores_ignored"`);
        await queryRunner.query(`DROP TABLE "user_ignores"`);
    }

}
