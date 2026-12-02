import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

import { UsersEntity } from "./auth.entity";

/**
 * Mail account: what you sign in with (email +
 * password). It owns one or more chat profiles
 * (the `users` table). A chat profile can be moved
 * to another mail account.
 */
@Entity("mail_accounts")
export class MailAccountEntity {
  @PrimaryGeneratedColumn()
  accountId: number;

  /** Always stored lowercased; unique. */
  @Column({ type: "varchar", length: 320, unique: true })
  email: string;

  /** Null until the owner sets one from the setup email. */
  @Column({ type: "varchar", nullable: true })
  password: string | null;

  @Column({ type: "boolean", default: false })
  isEmailVerified: boolean;

  /** Chat profile opened on the next sign-in. */
  @Column({ type: "integer", nullable: true })
  lastProfileId: number | null;

  @OneToMany(() => UsersEntity, (user) => user.account)
  profiles: UsersEntity[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
