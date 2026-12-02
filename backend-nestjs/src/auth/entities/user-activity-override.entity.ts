import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from "typeorm";

import { UsersEntity } from "./auth.entity";

/**
 * Per-person exception to ownerId's activity
 * privacy, as seen by targetId.
 *
 * Each field: true = show, false = hide,
 * null = follow the global setting.
 */
@Entity("user_activity_overrides")
@Unique("UQ_user_activity_overrides_pair", ["ownerId", "targetId"])
@Index("IDX_user_activity_overrides_target", ["targetId"])
export class UserActivityOverrideEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  ownerId: number;

  @Column()
  targetId: number;

  @Column({ type: "boolean", nullable: true })
  onlineStatus: boolean | null;

  @Column({ type: "boolean", nullable: true })
  lastSeen: boolean | null;

  @Column({ type: "boolean", nullable: true })
  readReceipts: boolean | null;

  @Column({ type: "boolean", nullable: true })
  typingIndicator: boolean | null;

  @ManyToOne(() => UsersEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "ownerId" })
  owner: UsersEntity;

  @ManyToOne(() => UsersEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "targetId" })
  target: UsersEntity;

  @UpdateDateColumn()
  updatedAt: Date;
}
