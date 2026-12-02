import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';

dotenv.config();

export const AppDataSource = new DataSource({
  type: 'postgres',

  url: process.env.DATABASE_URL,

  synchronize: false,

  logging:
    process.env.DB_LOG_QUERIES === 'true' ? true : ['error', 'warn'],

  entities: ['src/**/*.entity{.ts,.js}'],

  migrations: ['src/migrations/*.ts'],
});