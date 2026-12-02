import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from "typeorm";

import { UsersEntity } from "./auth.entity";

/**
 * ignorerId ignores ignoredId. ignoredId can still
 * send direct messages, but they are held back:
 * never delivered, no notification, no unread count.
 * ignorerId can read them in "Ignored messages".
 */
@Entity("user_ignores")
@Unique("UQ_user_ignores_pair", ["ignorerId", "ignoredId"])
@Index("IDX_user_ignores_ignored", ["ignoredId"])
export class UserIgnoreEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  ignorerId: number;

  @Column()
  ignoredId: number;

  @ManyToOne(() => UsersEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "ignorerId" })
  ignorer: UsersEntity;

  @ManyToOne(() => UsersEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "ignoredId" })
  ignored: UsersEntity;

  @CreateDateColumn()
  createdAt: Date;
}
