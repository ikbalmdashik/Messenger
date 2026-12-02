import { MigrationInterface, QueryRunner } from "typeorm";

export class ActivityPrivacy1795199000000 implements MigrationInterface {
    name = 'ActivityPrivacy1795199000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "users"
            ADD "activityPrivacy" jsonb
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "activityPrivacy"`);
    }

}
