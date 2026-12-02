import { MigrationInterface, QueryRunner } from "typeorm";

export class ActivityOverrides1795199500000 implements MigrationInterface {
    name = 'ActivityOverrides1795199500000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "user_activity_overrides" (
                "id" SERIAL NOT NULL,
                "ownerId" integer NOT NULL,
                "targetId" integer NOT NULL,
                "onlineStatus" boolean,
                "lastSeen" boolean,
                "readReceipts" boolean,
                "typingIndicator" boolean,
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_user_activity_overrides_pair" UNIQUE ("ownerId", "targetId"),
                CONSTRAINT "PK_user_activity_overrides_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_user_activity_overrides_target" ON "user_activity_overrides" ("targetId")
        `);
        await queryRunner.query(`
            ALTER TABLE "user_activity_overrides"
            ADD CONSTRAINT "FK_user_activity_overrides_owner" FOREIGN KEY ("ownerId")
            REFERENCES "users"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "user_activity_overrides"
            ADD CONSTRAINT "FK_user_activity_overrides_target" FOREIGN KEY ("targetId")
            REFERENCES "users"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user_activity_overrides" DROP CONSTRAINT "FK_user_activity_overrides_target"`);
        await queryRunner.query(`ALTER TABLE "user_activity_overrides" DROP CONSTRAINT "FK_user_activity_overrides_owner"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_user_activity_overrides_target"`);
        await queryRunner.query(`DROP TABLE "user_activity_overrides"`);
    }

}
