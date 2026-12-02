import {
  Column,
  Entity,
  JoinColumn,
  OneToMany,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  UpdateDateColumn,
} from "typeorm";

import { ChatMessageEntity } from "@/chat/entities/chat.entity";
import { MailAccountEntity } from "./mail-account.entity";

/*
 * ============================================================
 * USERS
 * ============================================================
 */

export interface UserAddress {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface UserEducation {
  institution: string;
  degree?: string;
  fieldOfStudy?: string;
  startYear?: number | null;
  endYear?: number | null;
  current?: boolean;
  description?: string;
}

export interface UserSocialLink {
  platform: string;
  url: string;
}

/**
 * Extra contact info. Phone lives in its own column;
 * the sign-in email lives on the mail account and is
 * never shown publicly.
 */
export interface UserContact {
  /**
   * Public email shown on the profile (Privacy → Contact
   * details). Can be the sign-in email, or any other.
   */
  email?: string;
  website?: string;
  socials?: UserSocialLink[];
}

export type ProfileVisibility =
  | "EVERYONE"
  | "CONTACTS"
  | "ONLY_ME";

export interface UserPrivacy {
  /** Email, phone, website, social links */
  contact: ProfileVisibility;
  education: ProfileVisibility;
  /** City / state / country */
  location: ProfileVisibility;
}

export type GroupPermissionLevel = "ALL" | "ADMINS";

export interface GroupPermissionDefaults {
  addMembers: GroupPermissionLevel;
  editInfo: GroupPermissionLevel;
  sendMessages: GroupPermissionLevel;
}

export type GroupInviteLevel =
  | "EVERYONE"
  | "CONTACTS"
  | "NOBODY";

export interface UserGroupSettings {
  /** Permissions applied to groups this user creates */
  defaults: GroupPermissionDefaults;
  /** Who may add this user to a group */
  whoCanAddMe: GroupInviteLevel;
}

export const DEFAULT_GROUP_SETTINGS: UserGroupSettings = {
  defaults: {
    addMembers: "ADMINS",
    editInfo: "ADMINS",
    sendMessages: "ALL",
  },
  whoCanAddMe: "EVERYONE",
};

/**
 * Who can see my online status / last seen.
 * EVERYONE: anyone I share a chat or group with.
 * DIRECT:   only people I have a 1:1 chat with.
 */
export type ActivityVisibility =
  | "EVERYONE"
  | "DIRECT"
  | "NOBODY";

export interface UserActivityPrivacy {
  onlineStatus: ActivityVisibility;
  lastSeen: ActivityVisibility;
  /** Others see "Seen" when I read their messages. */
  readReceipts: boolean;
  /** Others see "typing…" while I type. */
  typingIndicator: boolean;
}

export const DEFAULT_ACTIVITY_PRIVACY: UserActivityPrivacy = {
  onlineStatus: "EVERYONE",
  lastSeen: "EVERYONE",
  readReceipts: true,
  typingIndicator: true,
};

export const DEFAULT_PRIVACY: UserPrivacy = {
  contact: "CONTACTS",
  education: "EVERYONE",
  location: "EVERYONE",
};

@Entity("users")
export class UsersEntity {
  @PrimaryGeneratedColumn()
  userId: number;

  @Column()
  fullName: string;

  @Column()
  phone: string;

  /**
   * Mail account this chat profile belongs to (the
   * login). Email and password live there.
   */
  @Column()
  @Index()
  accountId: number;

  @ManyToOne(
    () => MailAccountEntity,
    (account) => account.profiles,
    { onDelete: "CASCADE" },
  )
  @JoinColumn({ name: "accountId" })
  account: MailAccountEntity;

  @Column({
    unique: true,
    nullable: true,
  })
  publicId: string;

  @Column()
  role: string;

  /**
   * "Verified" badge: copied from the owning mail
   * account when it is verified or the profile moves.
   */
  @Column({
    default: false,
  })
  isEmailVerified: boolean;

  /**
   * Updated when the user's last socket disconnects.
   * Used for "last seen" in the chat header.
   */
  @Column({
    type: "timestamp",
    nullable: true,
  })
  lastSeenAt: Date | null;

  /**
   * Postal address. Only city/state/country
   * are shown on the public profile.
   */
  @Column({
    type: "jsonb",
    nullable: true,
  })
  address: UserAddress | null;

  /**
   * Education history, newest first.
   */
  @Column({
    type: "jsonb",
    nullable: true,
  })
  education: UserEducation[] | null;

  @Column({
    type: "jsonb",
    nullable: true,
  })
  contact: UserContact | null;

  /**
   * Who can see each profile section.
   * Null means DEFAULT_PRIVACY.
   */
  @Column({
    type: "jsonb",
    nullable: true,
  })
  privacy: UserPrivacy | null;

  /**
   * Online / last seen / read receipts / typing.
   * Null means DEFAULT_ACTIVITY_PRIVACY.
   */
  @Column({
    type: "jsonb",
    nullable: true,
  })
  activityPrivacy: UserActivityPrivacy | null;

  @Column({
    type: "jsonb",
    nullable: true,
  })
  groupSettings: UserGroupSettings | null;

  /**
   * Hidden from search / profiles and cannot be
   * messaged. Logging in again reactivates.
   */
  @Column({
    type: "boolean",
    default: false,
  })
  isDeactivated: boolean;

  @Column({
    type: "timestamp",
    nullable: true,
  })
  deactivatedAt: Date | null;

  /**
   * Messages sent by this user.
   *
   * There is no receivedMessages relationship anymore.
   *
   * In the new conversation architecture, received messages
   * are determined through:
   *
   * Conversation
   *      ↓
   * ConversationParticipant
   *      ↓
   * User
   */
  @OneToMany(
    () => ChatMessageEntity,
    (chat) => chat.sender,
  )
  sentMessages: ChatMessageEntity[];

  /**
   * User login sessions.
   */
  @OneToMany(
    () => UserSessionEntity,
    (session) => session.user,
  )
  sessions: UserSessionEntity[];
}

/*
 * ============================================================
 * AUTH TOKENS
 * ============================================================
 */

@Entity("auth_tokens")
export class AuthTokenEntity {
  @PrimaryGeneratedColumn()
  id: number;

  /** Mail account the token is for (null: setup of a new email). */
  @Column({ type: "integer", nullable: true })
  @Index()
  accountId: number | null;

  /** Chat profile involved (e.g. a profile being moved). */
  @Column({ type: "integer", nullable: true })
  userId: number | null;

  /** Email involved (setup of a new account, a new email). */
  @Column({ type: "varchar", length: 320, nullable: true })
  email: string | null;

  @Column({
    unique: true,
  })
  token: string;

  @Column()
  usedFor: string;

  @Column()
  expiresAt: Date;

  @Column({
    default: false,
  })
  used: boolean;

  @Column()
  createdAt: Date;
}

/*
 * ============================================================
 * OTP
 * ============================================================
 */

export enum OtpType {
  FORGOT_PASSWORD = "FORGOT_PASSWORD",
}

@Entity("auth_otps")
@Index(
  "IDX_ACCOUNT_OTP_LOOKUP",
  [
    "accountId",
    "usedFor",
    "isUsed",
    "expiresAt",
  ],
)
export class AuthOtpEntity {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({
    type: "int",
  })
  accountId: number;

  @ManyToOne(
    () => MailAccountEntity,
    {
      onDelete: "CASCADE",
    },
  )
  @JoinColumn({
    name: "accountId",
  })
  account: MailAccountEntity;

  @Column({
    length: 255,
  })
  otpHash: string;

  @Column()
  usedFor: string;

  @Column({
    type: "timestamp with time zone",
  })
  expiresAt: Date;

  @Column({
    default: false,
  })
  isUsed: boolean;

  @Column({
    default: 0,
  })
  attempts: number;

  @Column({
    nullable: true,
  })
  ipAddress?: string;

  @CreateDateColumn({
    type: "timestamp with time zone",
  })
  createdAt: Date;
}

/*
 * ============================================================
 * USER SESSIONS
 * ============================================================
 */

export enum SessionStatus {
  ACTIVE = "ACTIVE",
  REVOKED = "REVOKED",
  EXPIRED = "EXPIRED",
}

@Entity("user_sessions")
export class UserSessionEntity {
  @PrimaryGeneratedColumn()
  sessionId: number;

  /** The signed-in mail account. */
  @Column()
  @Index()
  accountId: number;

  @ManyToOne(
    () => MailAccountEntity,
    {
      onDelete: "CASCADE",
    },
  )
  @JoinColumn({
    name: "accountId",
  })
  account: MailAccountEntity;

  /**
   * The chat profile in use. Null until the account
   * creates (or picks) one.
   */
  @Column({ type: "integer", nullable: true })
  @Index()
  userId: number | null;

  @ManyToOne(
    () => UsersEntity,
    (user) => user.sessions,
    {
      onDelete: "SET NULL",
      nullable: true,
    },
  )
  @JoinColumn({
    name: "userId",
  })
  user: UsersEntity | null;

  /**
   * Unique identifier for the JWT/session.
   *
   * Prefer storing a JTI or SHA-256 token hash here.
   */
  @Column({
    unique: true,
  })
  @Index()
  tokenIdentifier: string;

  /**
   * Device/browser information.
   */
  @Column({
    nullable: true,
  })
  deviceInfo: string;

  /**
   * IP address used by the session.
   */
  @Column({
    nullable: true,
  })
  ipAddress: string;

  /**
   * Current session status.
   */
  @Column({
    type: "enum",
    enum: SessionStatus,
    default: SessionStatus.ACTIVE,
  })
  status: SessionStatus;

  /**
   * Session expiration time.
   */
  @Column({
    type: "timestamp",
  })
  expiresAt: Date;

  /**
   * Last time this session was active.
   */
  @Column({
    type: "timestamp",
    nullable: true,
  })
  lastActiveAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}