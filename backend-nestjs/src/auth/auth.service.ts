import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { LoginDto } from './dto/create-auth.dto';
import { JwtService } from '@nestjs/jwt';
import {
  AuthOtpEntity,
  AuthTokenEntity,
  DEFAULT_GROUP_SETTINGS,
  DEFAULT_PRIVACY,
  DEFAULT_ACTIVITY_PRIVACY,
  ActivityVisibility,
  UserActivityPrivacy,
  GroupInviteLevel,
  UserGroupSettings,
  ProfileVisibility,
  UserAddress,
  UserContact,
  UserEducation,
  UserPrivacy,
  UsersEntity,
  UserSessionEntity,
  UserSocialLink,
} from './entities/auth.entity';
import { UserBlockEntity } from './entities/user-block.entity';
import { UserIgnoreEntity } from './entities/user-ignore.entity';
import { UserActivityOverrideEntity } from './entities/user-activity-override.entity';

/**
 * Usernames that would clash with app routes
 * (/<username> is a public profile). Keep in sync
 * with frontend app/routes/routes.tsx.
 */
export const RESERVED_PUBLIC_IDS = new Set([
  'login',
  'register',
  'chat',
  'settings',
  'verify',
  'secure-session',
  '404',
  'not-found',
  'pages',
  'api',
  'home',
  'favicon.ico',
  'setup',
  'create-profile',
]);

export const ACTIVITY_KEYS = [
  'onlineStatus',
  'lastSeen',
  'readReceipts',
  'typingIndicator',
] as const;

export type ActivityKey = (typeof ACTIVITY_KEYS)[number];

/** true = show, false = hide, null = follow global. */
export type ActivityOverride = Record<ActivityKey, boolean | null>;
import { MoreThan, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from "bcrypt";
import { customAlphabet } from 'nanoid';
import { AuthLinkAction, MailService, normalizeEmail } from '@/mailer/mail.service';
import { MailAccountEntity } from './entities/mail-account.entity';
import { SessionEventsService } from './session-events.service';

const MAX_EDUCATION_ENTRIES = 10;
const MAX_SOCIAL_LINKS = 8;

const VISIBILITY_LEVELS: ProfileVisibility[] = [
  'EVERYONE',
  'CONTACTS',
  'ONLY_ME',
];

/**
 * Accept only http(s) links (blocks javascript: etc.).
 * Adds https:// when the scheme is missing.
 */
const cleanUrl = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim().slice(0, 300);

  if (!trimmed) {
    return undefined;
  }

  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const url = new URL(withScheme);

    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Trim a free-text field and cap its length.
 * Returns undefined for empty values.
 */
const cleanText = (
  value: unknown,
  maxLength: number,
): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim().slice(0, maxLength);

  return trimmed ? trimmed : undefined;
};

const cleanYear = (
  value: unknown,
): number | null => {
  const year = Number(value);

  if (
    value === null ||
    value === undefined ||
    value === '' ||
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 2100
  ) {
    return null;
  }

  return year;
};

export interface ValidateLinkOptions {
  token: string;
  newPassword?: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UsersEntity)
    private userRepository: Repository<UsersEntity>,

    @InjectRepository(AuthTokenEntity)
    private auth_repo: Repository<AuthTokenEntity>,

    @InjectRepository(AuthOtpEntity)
    private auth_otp_repo: Repository<AuthOtpEntity>,

    @InjectRepository(UserSessionEntity)
    private userSessionRepository: Repository<UserSessionEntity>,

    @InjectRepository(UserBlockEntity)
    private blockRepository: Repository<UserBlockEntity>,

    @InjectRepository(UserIgnoreEntity)
    private ignoreRepository: Repository<UserIgnoreEntity>,

    @InjectRepository(UserActivityOverrideEntity)
    private activityOverrideRepository: Repository<UserActivityOverrideEntity>,

    @InjectRepository(MailAccountEntity)
    private accountRepository: Repository<MailAccountEntity>,

    private jwtService: JwtService,

    private sessionEvents: SessionEventsService,

    private mailService: MailService,
  ) { };

  /**
   * Expire every active session of a user (deactivate,
   * delete) and tell the affected browsers.
   */
  private async ExpireAllSessions(userId: number) {
    const sessions = await this.userSessionRepository.find({
      where: { userId: Number(userId), expiresAt: MoreThan(new Date()) },
      select: { sessionId: true, accountId: true },
    });

    await this.userSessionRepository.update(
      { userId: Number(userId), expiresAt: MoreThan(new Date()) },
      { expiresAt: new Date() },
    );

    for (const session of sessions) {
      this.sessionEvents.emit({
        type: 'revoked',
        accountId: session.accountId,
        sessionId: session.sessionId,
      });
    }
  }

  // hash password using bcrypt
  async HashPassword(password: string) {
    const salt = await bcrypt.genSalt(10);
    return await bcrypt.hash(password, salt);
  }

  /** Mail account for an email (any case), or null. */
  FindAccountByEmail(email: unknown) {
    const normalized = normalizeEmail(email);

    return normalized
      ? this.accountRepository.findOne({ where: { email: normalized } })
      : Promise.resolve(null);
  }

  /**
   * Step 1 of signing in (and of "verify it's you"):
   * check the password or emailed code and hand out a
   * short-lived one-time token for the next step.
   */
  async validateUser(loginDto: LoginDto) {
    const { email, password, otp } = loginDto;

    if (!password && !otp) {
      return {
        success: false,
        message: 'Password or code is required',
      };
    }

    const account = await this.FindAccountByEmail(email);

    if (!account) {
      return {
        success: false,
        message: 'No account uses this email.',
      };
    }

    if (otp) {
      const otpRecord = await this.auth_otp_repo.findOne({
        where: {
          accountId: account.accountId,
          isUsed: false,
        },
        order: {
          createdAt: 'DESC',
        },
      });

      if (!otpRecord) {
        return {
          success: false,
          message: 'Invalid or already used code',
        };
      }

      if (new Date() > new Date(otpRecord.expiresAt)) {
        return {
          success: false,
          message: 'The code has expired',
        };
      }

      if (otpRecord.attempts >= 5) {
        otpRecord.isUsed = true;
        await this.auth_otp_repo.save(otpRecord);
        throw new BadRequestException('Too many failed attempts. Please request a new code.');
      }

      const isMatch = await bcrypt.compare(String(otp).trim(), otpRecord.otpHash);

      if (!isMatch) {
        otpRecord.attempts += 1;
        await this.auth_otp_repo.save(otpRecord);
        throw new UnauthorizedException('Invalid code');
      }

      otpRecord.isUsed = true;
      await this.auth_otp_repo.save(otpRecord);
    } else {
      if (!account.password) {
        return {
          success: false,
          noPassword: true,
          message: "This account has no password yet. Use the setup email to set one.",
        };
      }

      const isPasswordValid = await bcrypt.compare(
        String(password),
        account.password,
      );

      if (!isPasswordValid) {
        return {
          success: false,
          message: 'Wrong password',
        };
      }
    }

    // Older unused step tokens are void.
    await this.auth_repo.update(
      { accountId: account.accountId, used: false, usedFor: 'STEP' },
      { used: true },
    );

    const token = customAlphabet(
      '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
      64,
    )();

    await this.auth_repo.save({
      accountId: account.accountId,
      token,
      usedFor: 'STEP',
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 1000 * 60 * 15),
      used: false,
    });

    return {
      success: true,
      token,
    };
  }

  /**
   * What an emailed link is for, without using it
   * (the page then shows the right form).
   */
  async LinkInfo(token: unknown) {
    const record =
      typeof token === 'string' && token
        ? await this.auth_repo.findOne({ where: { token } })
        : null;

    const actions: string[] = [
      AuthLinkAction.VERIFY_EMAIL,
      AuthLinkAction.RESET_PASSWORD,
      AuthLinkAction.CHANGE_EMAIL,
    ];

    if (!record || !record.accountId || !actions.includes(record.usedFor)) {
      return { valid: false, reason: 'notfound' as const };
    }

    if (record.used || record.expiresAt < new Date()) {
      return { valid: false, reason: 'expired' as const, action: record.usedFor };
    }

    return {
      valid: true,
      action: record.usedFor,
      email: record.usedFor === AuthLinkAction.CHANGE_EMAIL ? record.email : null,
    };
  }

  /**
   * Emailed links (/verify/:token): confirm email,
   * reset password, confirm a new sign-in email.
   */
  async validateLink(options: ValidateLinkOptions) {
    const { token, newPassword } = options;

    const record = await this.auth_repo.findOne({
      where: { token },
    });

    if (!record || !record.accountId) {
      throw new NotFoundException('Link not found or invalid');
    }

    if (record.used) {
      throw new BadRequestException('Link has already been used');
    }

    if (record.expiresAt < new Date()) {
      throw new BadRequestException('Link has expired. Please request a new one.');
    }

    const account = await this.accountRepository.findOne({
      where: { accountId: record.accountId },
    });

    if (!account) {
      throw new NotFoundException('This account no longer exists');
    }

    switch (record.usedFor) {
      case AuthLinkAction.VERIFY_EMAIL: {
        record.used = true;
        await this.auth_repo.save(record);

        if (!account.isEmailVerified) {
          await this.MarkAccountVerified(account);
        }

        return {
          success: true,
          action: AuthLinkAction.VERIFY_EMAIL,
          message: 'Email confirmed! You can now sign in.',
        };
      }

      case AuthLinkAction.RESET_PASSWORD: {
        if (!newPassword) {
          throw new BadRequestException(
            'newPassword is required to complete password reset',
          );
        }

        this.AssertPassword(newPassword);

        account.password = await this.HashPassword(newPassword);
        await this.accountRepository.save(account);

        record.used = true;
        await this.auth_repo.save(record);

        return {
          success: true,
          action: AuthLinkAction.RESET_PASSWORD,
          message: 'Password reset successfully. You can now sign in.',
        };
      }

      case AuthLinkAction.CHANGE_EMAIL: {
        const newEmail = normalizeEmail(record.email);

        if (!newEmail) {
          throw new BadRequestException('Link not found or invalid');
        }

        const taken = await this.FindAccountByEmail(newEmail);

        if (taken && taken.accountId !== account.accountId) {
          throw new BadRequestException('Another account already uses this email.');
        }

        const oldEmail = account.email;

        account.email = newEmail;
        await this.accountRepository.save(account);

        record.used = true;
        await this.auth_repo.save(record);

        // Proves ownership of the new address too.
        await this.MarkAccountVerified(account);

        void this.mailService
          .SendEmailChangedNotice(oldEmail, newEmail)
          .catch(() => undefined);

        return {
          success: true,
          action: AuthLinkAction.CHANGE_EMAIL,
          message: `Your sign-in email is now ${newEmail}.`,
        };
      }

      default:
        throw new BadRequestException('Unsupported link action type');
    }
  }

  /** Minimum password rules (shared by setup / reset / change). */
  AssertPassword(password: unknown): asserts password is string {
    if (typeof password !== 'string' || password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters.');
    }

    if (password.length > 128) {
      throw new BadRequestException('Password is too long.');
    }
  }

  /** Account confirmed: its chat profiles get the badge. */
  async MarkAccountVerified(account: MailAccountEntity) {
    if (!account.isEmailVerified) {
      account.isEmailVerified = true;
      await this.accountRepository.save(account);
    }

    await this.userRepository.update(
      { accountId: account.accountId },
      { isEmailVerified: true },
    );
  }

  /**
   * Step 2 of signing in: trade the one-time token
   * from validateUser for a session. An unconfirmed
   * email gets a confirmation link instead.
   */
  async validateTokenAndLogin(
    token: string,
    client: { userAgent?: string; ipAddress?: string } = {},
  ) {
    if (!token) {
      throw new BadRequestException('Token is required!');
    }

    const record = await this.auth_repo.findOne({
      where: { token },
    });

    if (
      !record ||
      !record.accountId ||
      record.usedFor !== 'STEP' ||
      record.used ||
      record.expiresAt < new Date()
    ) {
      throw new UnauthorizedException('Sign-in expired. Please try again.');
    }

    const account = await this.accountRepository.findOne({
      where: { accountId: record.accountId },
    });

    if (!account) {
      throw new UnauthorizedException('Account not found');
    }

    record.used = true;
    record.usedFor = 'LOGIN';
    await this.auth_repo.save(record);

    if (!account.isEmailVerified) {
      await this.mailService
        .Send_Link(account.email, AuthLinkAction.VERIFY_EMAIL)
        .catch(() => undefined);

      throw new ForbiddenException(
        `Confirm your email first. We sent a link to ${account.email}.`,
      );
    }

    return this.CreateSession(account, client);
  }

  /**
   * New session for a mail account. It opens the last
   * used chat profile, else the first one, else none
   * (the browser then asks to create one).
   */
  async CreateSession(
    account: MailAccountEntity,
    client: { userAgent?: string; ipAddress?: string } = {},
  ) {
    const profiles = await this.userRepository.find({
      where: { accountId: account.accountId },
      select: { userId: true },
      order: { userId: 'ASC' },
    });

    const profileId =
      profiles.find((profile) => profile.userId === account.lastProfileId)
        ?.userId ??
      profiles[0]?.userId ??
      null;

    const sessionJwt = this.jwtService.sign({
      sub: {
        account: account.accountId,
      },
      jti: customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 16)(),
    }, {
      secret: process.env.JWT_SECRET,
      expiresIn: '1d',
    });

    const newSession = await this.userSessionRepository.save({
      accountId: account.accountId,
      userId: profileId,
      tokenIdentifier: sessionJwt,
      deviceInfo: (client.userAgent ?? '').slice(0, 300) || 'Unknown device',
      ipAddress: (client.ipAddress ?? '').slice(0, 64) || 'Unknown',
      lastActiveAt: new Date(),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    this.sessionEvents.emit({
      type: 'created',
      accountId: account.accountId,
      sessionId: newSession.sessionId,
    });

    return {
      accountId: account.accountId,
      userId: profileId,
      needsProfile: profileId === null,
      access_token: newSession.tokenIdentifier,
    };
  }

  async logout(token: string) {
    const session = await this.userSessionRepository.findOne({
      where: {
        tokenIdentifier: token,
      },
    });

    if (!session) {
      return;
    }

    session.expiresAt = new Date();
    session.lastActiveAt = new Date();

    await this.userSessionRepository.save(session);

    this.sessionEvents.emit({
      type: 'revoked',
      accountId: session.accountId,
      sessionId: session.sessionId,
    });
  }

  /**
   * Forgot password (after the emailed code): set a
   * new password with the one-time step token.
   */
  async change_password(token: string, newPassword: string) {
    const resetToken = await this.auth_repo.findOne({
      where: { token },
    });

    if (
      !resetToken ||
      !resetToken.accountId ||
      resetToken.usedFor !== 'STEP' ||
      resetToken.used
    ) {
      throw new BadRequestException('Verification expired. Please try again.');
    }

    if (resetToken.expiresAt < new Date()) {
      throw new BadRequestException('Verification expired. Please try again.');
    }

    this.AssertPassword(newPassword);

    await this.accountRepository.update(
      { accountId: resetToken.accountId },
      { password: await this.HashPassword(newPassword) },
    );

    await this.auth_repo.update({ id: resetToken.id }, { used: true });

    return { success: true };
  }

  /**
   * Active session for a token. Runs on every request,
   * so no joins: callers load what they need.
   */
  async findValidToken(token: string) {
    if (!token) {
      return null;
    }

    const session = await this.userSessionRepository.findOne({
      where: {
        tokenIdentifier: token,
      },
    });

    if (!session || session.expiresAt < new Date()) {
      return null;
    }

    return session;
  }

  async searchByPublicId(publicId: string): Promise<UsersEntity[]> {
    const search = publicId.trim();

    // Don't search for empty or very short values
    if (search.length < 2) {
      return [];
    }

    return this.userRepository
      .createQueryBuilder("user")
      .select([
        "user.userId",
        "user.fullName",
        "user.publicId",
        "user.isEmailVerified",
      ])
      .where("user.publicId ILIKE :publicId", {
        publicId: `${search}%`,
      })
      .andWhere('"user"."isDeactivated" = false')
      .orderBy("user.publicId", "ASC")
      .limit(10)
      .getMany();
  }

  /**
   * Who is signed in: the mail account and the chat
   * profile in use (null -> create one first).
   */
  async getUserByToken(token: string) {
    const session = await this.findValidToken(token);

    if (!session) {
      throw new UnauthorizedException('Invalid or expired session token.');
    }

    const [account, user] = await Promise.all([
      this.accountRepository.findOne({
        where: { accountId: session.accountId },
        select: { accountId: true, email: true, isEmailVerified: true },
      }),
      session.userId
        ? this.userRepository.findOne({
            where: { userId: session.userId },
            select: {
              userId: true,
              fullName: true,
              phone: true,
              publicId: true,
              role: true,
              isDeactivated: true,
            },
          })
        : Promise.resolve(null),
    ]);

    if (!account) {
      throw new UnauthorizedException('Account not found.');
    }

    return {
      accountId: account.accountId,
      email: account.email,
      isEmailVerified: account.isEmailVerified,
      needsProfile: !user,
      userId: user?.userId ?? null,
      fullName: user?.fullName ?? null,
      phone: user?.phone ?? null,
      publicId: user?.publicId ?? null,
      role: user?.role ?? null,
      isDeactivated: Boolean(user?.isDeactivated),
    };
  }

  /**
   * Public profile. Sections are filtered by the
   * owner's privacy settings and who is viewing:
   *
   * EVERYONE -> anyone
   * CONTACTS -> people who share a conversation
   * ONLY_ME  -> the owner only
   */
  async GetDataByPublicId(
    publicId: string,
    viewerId: number | null = null,
  ) {
    const user = await this.userRepository.findOne({
      where: { publicId },
      select: {
        userId: true,
        fullName: true,
        phone: true,
        publicId: true,
        role: true,
        isEmailVerified: true,
        address: true,
        education: true,
        contact: true,
        privacy: true,
        isDeactivated: true,
      },
    });

    if (!user) {
      return null;
    }

    const isOwner = viewerId !== null && viewerId === user.userId;

    if (user.isDeactivated && !isOwner) {
      return null;
    }

    const privacy = { ...DEFAULT_PRIVACY, ...(user.privacy ?? {}) };

    const block =
      viewerId !== null && !isOwner
        ? await this.GetBlockStatus(viewerId, user.userId)
        : { blockedByMe: false, blockedMe: false };

    const isContact =
      !isOwner && viewerId !== null
        ? await this.SharesConversation(user.userId, viewerId)
        : false;

    const canSee = (visibility: ProfileVisibility) =>
      isOwner ||
      (!block.blockedMe &&
        (visibility === 'EVERYONE' ||
          (visibility === 'CONTACTS' && isContact)));

    const showContact = canSee(privacy.contact);
    const showEducation = canSee(privacy.education);
    const showLocation = canSee(privacy.location);

    return {
      userId: user.userId,
      fullName: user.fullName,
      publicId: user.publicId,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
      isOwner,
      blockedByMe: block.blockedByMe,
      blockedMe: block.blockedMe,
      ignoredByMe:
        viewerId !== null && !isOwner
          ? await this.IsIgnoring(viewerId, user.userId)
          : false,

      // Public email the user chose (contact.email). The
      // sign-in email stays private.
      email: showContact ? user.contact?.email || null : null,
      phone: showContact ? user.phone || null : null,
      contact: showContact ? user.contact ?? null : null,

      education: showEducation ? user.education ?? [] : null,

      location:
        showLocation && user.address
          ? {
              city: user.address.city ?? null,
              state: user.address.state ?? null,
              country: user.address.country ?? null,
            }
          : null,

      /*
       * Lets the page say "hidden" instead of
       * "nothing added".
       */
      hidden: {
        contact: !showContact,
        education: !showEducation,
        location: !showLocation,
      },

      ...(isOwner ? { privacy } : {}),
    };
  }

  private async SharesConversation(
    userId: number,
    otherUserId: number,
  ): Promise<boolean> {
    const rows = await this.userRepository.query(
      `
        SELECT 1
        FROM "conversation_participants" a
        JOIN "conversation_participants" b
          ON a."conversationId" = b."conversationId"
        WHERE a."userId" = $1 AND b."userId" = $2
        LIMIT 1
      `,
      [Number(userId), Number(otherUserId)],
    );

    return Array.isArray(rows) && rows.length > 0;
  }

  /*
   * ============================================================
   * MY PROFILE (personal, contact, address, education, privacy)
   * ============================================================
   */

  async GetMyProfile(userId: number) {
    const user = await this.userRepository.findOne({
      where: { userId: Number(userId) },
      select: {
        userId: true,
        accountId: true,
        fullName: true,
        phone: true,
        publicId: true,
        role: true,
        isEmailVerified: true,
        address: true,
        education: true,
        contact: true,
        privacy: true,
        groupSettings: true,
        activityPrivacy: true,
        isDeactivated: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const account = await this.accountRepository.findOne({
      where: { accountId: user.accountId },
      select: { accountId: true, email: true },
    });

    return {
      userId: user.userId,
      accountId: user.accountId,
      fullName: user.fullName,
      // Sign-in email of the owning mail account.
      email: account?.email ?? '',
      phone: user.phone ?? '',
      publicId: user.publicId,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
      address: user.address ?? null,
      education: user.education ?? [],
      contact: user.contact ?? null,
      privacy: { ...DEFAULT_PRIVACY, ...(user.privacy ?? {}) },
      groupSettings: this.ResolveGroupSettings(user.groupSettings),
      activityPrivacy: this.ResolveActivityPrivacy(user.activityPrivacy),
      isDeactivated: Boolean(user.isDeactivated),
    };
  }

  ResolveActivityPrivacy(
    settings: UserActivityPrivacy | null | undefined,
  ): UserActivityPrivacy {
    return { ...DEFAULT_ACTIVITY_PRIVACY, ...(settings ?? {}) };
  }

  async GetActivityPrivacy(userId: number): Promise<UserActivityPrivacy> {
    const user = await this.userRepository.findOne({
      where: { userId: Number(userId) },
      select: { userId: true, activityPrivacy: true },
    });

    return this.ResolveActivityPrivacy(user?.activityPrivacy);
  }

  /**
   * Partial update; unknown keys are ignored,
   * bad values rejected.
   */
  async UpdateActivityPrivacy(userId: number, body: unknown) {
    if (!body || typeof body !== 'object') {
      throw new BadRequestException('Invalid privacy settings.');
    }

    const raw = body as Record<string, unknown>;
    const settings = await this.GetActivityPrivacy(userId);
    const levels: ActivityVisibility[] = ['EVERYONE', 'DIRECT', 'NOBODY'];

    for (const key of ['onlineStatus', 'lastSeen'] as const) {
      if (raw[key] === undefined) {
        continue;
      }

      if (!levels.includes(raw[key] as ActivityVisibility)) {
        throw new BadRequestException(`Invalid value for ${key}.`);
      }

      settings[key] = raw[key] as ActivityVisibility;
    }

    for (const key of ['readReceipts', 'typingIndicator'] as const) {
      if (raw[key] === undefined) {
        continue;
      }

      if (typeof raw[key] !== 'boolean') {
        throw new BadRequestException(`Invalid value for ${key}.`);
      }

      settings[key] = raw[key] as boolean;
    }

    await this.userRepository.update(
      { userId: Number(userId) },
      { activityPrivacy: settings },
    );

    return settings;
  }

  /* ---------- Per-person exceptions ---------- */

  private toOverride(
    row: UserActivityOverrideEntity | null | undefined,
  ): ActivityOverride {
    return {
      onlineStatus: row?.onlineStatus ?? null,
      lastSeen: row?.lastSeen ?? null,
      readReceipts: row?.readReceipts ?? null,
      typingIndicator: row?.typingIndicator ?? null,
    };
  }

  /** All of ownerId's exceptions, by target user. */
  async GetActivityOverrides(
    ownerId: number,
  ): Promise<Map<number, ActivityOverride>> {
    const rows = await this.activityOverrideRepository.find({
      where: { ownerId: Number(ownerId) },
    });

    return new Map(
      rows.map((row) => [Number(row.targetId), this.toOverride(row)]),
    );
  }

  async GetActivityOverride(ownerId: number, targetId: number) {
    const row = await this.activityOverrideRepository.findOne({
      where: { ownerId: Number(ownerId), targetId: Number(targetId) },
    });

    return this.toOverride(row);
  }

  /**
   * Partial update of one person's exceptions.
   * Each value: true / false / null (= default).
   * A row with nothing left is removed.
   */
  async UpdateActivityOverride(
    ownerId: number,
    targetId: number,
    body: unknown,
  ) {
    if (Number(ownerId) === Number(targetId)) {
      throw new BadRequestException("That's you.");
    }

    if (!body || typeof body !== 'object') {
      throw new BadRequestException('Invalid privacy settings.');
    }

    const target = await this.userRepository.findOne({
      where: { userId: Number(targetId) },
      select: { userId: true },
    });

    if (!target) {
      throw new NotFoundException('User not found.');
    }

    const raw = body as Record<string, unknown>;

    const existing = await this.activityOverrideRepository.findOne({
      where: { ownerId: Number(ownerId), targetId: Number(targetId) },
    });

    const next = this.toOverride(existing);

    for (const key of ACTIVITY_KEYS) {
      if (raw[key] === undefined) {
        continue;
      }

      if (raw[key] !== null && typeof raw[key] !== 'boolean') {
        throw new BadRequestException(`Invalid value for ${key}.`);
      }

      next[key] = raw[key] as boolean | null;
    }

    const empty = ACTIVITY_KEYS.every((key) => next[key] === null);

    if (empty) {
      if (existing) {
        await this.activityOverrideRepository.remove(existing);
      }
    } else {
      await this.activityOverrideRepository.save(
        this.activityOverrideRepository.create({
          ...(existing ?? {}),
          ownerId: Number(ownerId),
          targetId: Number(targetId),
          ...next,
        }),
      );
    }

    return next;
  }

  async ListActivityOverrides(ownerId: number) {
    const rows = await this.activityOverrideRepository.find({
      where: { ownerId: Number(ownerId) },
      relations: { target: true },
      order: { updatedAt: 'DESC' },
    });

    return rows
      .filter((row) => row.target)
      .map((row) => ({
        userId: row.target.userId,
        fullName: row.target.fullName,
        publicId: row.target.publicId,
        ...this.toOverride(row),
      }));
  }

  ResolveGroupSettings(
    settings: UserGroupSettings | null | undefined,
  ): UserGroupSettings {
    return {
      defaults: {
        ...DEFAULT_GROUP_SETTINGS.defaults,
        ...(settings?.defaults ?? {}),
      },
      whoCanAddMe:
        settings?.whoCanAddMe ?? DEFAULT_GROUP_SETTINGS.whoCanAddMe,
    };
  }

  async GetGroupSettings(userId: number): Promise<UserGroupSettings> {
    const user = await this.userRepository.findOne({
      where: { userId: Number(userId) },
      select: { userId: true, groupSettings: true },
    });

    return this.ResolveGroupSettings(user?.groupSettings);
  }

  async UpdateGroupSettings(
    userId: number,
    body: {
      verificationToken?: unknown;
      defaults?: unknown;
      whoCanAddMe?: unknown;
    },
  ) {
    await this.VerifyActionToken(
      userId,
      body.verificationToken,
      'UPDATE_GROUP_SETTINGS',
    );

    const settings = await this.GetGroupSettings(userId);

    if (body.defaults !== undefined) {
      if (!body.defaults || typeof body.defaults !== 'object') {
        throw new BadRequestException('Invalid group defaults.');
      }

      const raw = body.defaults as Record<string, unknown>;

      for (const key of Object.keys(settings.defaults) as Array<
        keyof UserGroupSettings['defaults']
      >) {
        const value = raw[key];

        if (value === undefined) {
          continue;
        }

        if (value !== 'ALL' && value !== 'ADMINS') {
          throw new BadRequestException(`Invalid value for ${key}.`);
        }

        settings.defaults[key] = value;
      }
    }

    if (body.whoCanAddMe !== undefined) {
      const levels: GroupInviteLevel[] = ['EVERYONE', 'CONTACTS', 'NOBODY'];

      if (!levels.includes(body.whoCanAddMe as GroupInviteLevel)) {
        throw new BadRequestException('Invalid value for who can add you.');
      }

      settings.whoCanAddMe = body.whoCanAddMe as GroupInviteLevel;
    }

    await this.userRepository.update(
      { userId: Number(userId) },
      { groupSettings: settings },
    );

    return settings;
  }

  /*
   * ============================================================
   * SESSIONS (where you're logged in)
   * ============================================================
   */

  async ListSessions(accountId: number, currentToken?: string) {
    const sessions = await this.userSessionRepository.find({
      where: {
        accountId: Number(accountId),
        expiresAt: MoreThan(new Date()),
      },
      order: { lastActiveAt: 'DESC', createdAt: 'DESC' },
    });

    return sessions.map((session) => ({
      sessionId: session.sessionId,
      deviceInfo: session.deviceInfo,
      ipAddress: session.ipAddress,
      createdAt: session.createdAt,
      lastActiveAt: session.lastActiveAt ?? session.createdAt,
      expiresAt: session.expiresAt,
      isCurrent: session.tokenIdentifier === currentToken,
    }));
  }

  async RevokeSession(
    accountId: number,
    sessionId: number,
    verificationToken: unknown,
  ) {
    await this.VerifyAccountActionToken(accountId, verificationToken, 'REVOKE_SESSION');

    const session = await this.userSessionRepository.findOne({
      where: { sessionId: Number(sessionId), accountId: Number(accountId) },
    });

    if (!session) {
      throw new NotFoundException('Session not found.');
    }

    session.expiresAt = new Date();
    await this.userSessionRepository.save(session);

    this.sessionEvents.emit({
      type: 'revoked',
      accountId: session.accountId,
      sessionId: session.sessionId,
    });

    return { success: true };
  }

  async RevokeOtherSessions(
    accountId: number,
    currentToken: string | undefined,
    verificationToken: unknown,
  ) {
    await this.VerifyAccountActionToken(
      accountId,
      verificationToken,
      'REVOKE_OTHER_SESSIONS',
    );

    const sessions = await this.userSessionRepository.find({
      where: { accountId: Number(accountId), expiresAt: MoreThan(new Date()) },
    });

    const others = sessions.filter(
      (session) => session.tokenIdentifier !== currentToken,
    );

    for (const session of others) {
      session.expiresAt = new Date();
    }

    await this.userSessionRepository.save(others);

    for (const session of others) {
      this.sessionEvents.emit({
        type: 'revoked',
        accountId: session.accountId,
        sessionId: session.sessionId,
      });
    }

    return { success: true, revoked: others.length };
  }

  /**
   * Keep "last active" fresh without a DB write on
   * every request.
   */
  async TouchSession(session: UserSessionEntity) {
    const last = session.lastActiveAt
      ? new Date(session.lastActiveAt).getTime()
      : 0;

    if (Date.now() - last < 5 * 60 * 1000) {
      return;
    }

    await this.userSessionRepository.update(
      { sessionId: session.sessionId },
      { lastActiveAt: new Date() },
    );
  }

  /*
   * ============================================================
   * DEACTIVATE
   * ============================================================
   */

  async DeactivateMyAccount(userId: number, verificationToken: unknown) {
    await this.VerifyActionToken(userId, verificationToken, 'DEACTIVATE');

    await this.userRepository.update(
      { userId: Number(userId) },
      { isDeactivated: true, deactivatedAt: new Date() },
    );

    // Sign out everywhere.
    await this.ExpireAllSessions(userId);

    return { success: true };
  }

  async ReactivateMyAccount(userId: number, verificationToken: unknown) {
    await this.VerifyActionToken(userId, verificationToken, 'REACTIVATE');

    await this.userRepository.update(
      { userId: Number(userId) },
      { isDeactivated: false, deactivatedAt: null },
    );

    return { success: true };
  }

  async IsDeactivated(userId: number) {
    const user = await this.userRepository.findOne({
      where: { userId: Number(userId) },
      select: { userId: true, isDeactivated: true },
    });

    return Boolean(user?.isDeactivated);
  }

  /**
   * "Reset account" (profile part): clears contact,
   * address, education and blocks, and restores
   * default privacy and group settings. Name, email,
   * phone and password are kept.
   */
  async ResetProfileData(userId: number) {
    await this.userRepository.update(
      { userId: Number(userId) },
      {
        contact: null,
        address: null,
        education: null,
        privacy: null,
        groupSettings: null,
        activityPrivacy: null,
      },
    );

    await this.blockRepository.delete({ blockerId: Number(userId) });
    await this.activityOverrideRepository.delete({ ownerId: Number(userId) });
  }

  /*
   * ============================================================
   * BLOCKING
   * ============================================================
   */

  async GetBlockStatus(userId: number, otherUserId: number) {
    const rows = await this.blockRepository.find({
      where: [
        { blockerId: Number(userId), blockedId: Number(otherUserId) },
        { blockerId: Number(otherUserId), blockedId: Number(userId) },
      ],
    });

    return {
      blockedByMe: rows.some((row) => row.blockerId === Number(userId)),
      blockedMe: rows.some((row) => row.blockerId === Number(otherUserId)),
    };
  }

  async IsBlockedEitherWay(userId: number, otherUserId: number) {
    const status = await this.GetBlockStatus(userId, otherUserId);

    return status.blockedByMe || status.blockedMe;
  }

  async BlockUser(userId: number, targetUserId: number) {
    if (Number(userId) === Number(targetUserId)) {
      throw new BadRequestException("You can't block yourself.");
    }

    const target = await this.userRepository.findOne({
      where: { userId: Number(targetUserId) },
      select: { userId: true },
    });

    if (!target) {
      throw new NotFoundException('User not found.');
    }

    const existing = await this.blockRepository.findOne({
      where: { blockerId: Number(userId), blockedId: Number(targetUserId) },
    });

    if (!existing) {
      await this.blockRepository.save(
        this.blockRepository.create({
          blockerId: Number(userId),
          blockedId: Number(targetUserId),
        }),
      );
    }

    return this.GetBlockStatus(userId, targetUserId);
  }

  async UnblockUser(userId: number, targetUserId: number) {
    await this.blockRepository.delete({
      blockerId: Number(userId),
      blockedId: Number(targetUserId),
    });

    return this.GetBlockStatus(userId, targetUserId);
  }

  async ListBlocked(userId: number) {
    const rows = await this.blockRepository.find({
      where: { blockerId: Number(userId) },
      relations: { blocked: true },
      order: { createdAt: 'DESC' },
    });

    return rows
      .filter((row) => row.blocked)
      .map((row) => ({
        userId: row.blocked.userId,
        fullName: row.blocked.fullName,
        publicId: row.blocked.publicId,
        blockedAt: row.createdAt,
      }));
  }

  /*
   * ============================================================
   * IGNORING
   * ============================================================
   *
   * Softer than blocking: the ignored person can still
   * send, but their direct messages are held back and
   * only show in "Ignored messages".
   */

  async IsIgnoring(ignorerId: number, ignoredId: number) {
    const count = await this.ignoreRepository.count({
      where: { ignorerId: Number(ignorerId), ignoredId: Number(ignoredId) },
    });

    return count > 0;
  }

  /** IDs of everyone who ignores `userId`. */
  async GetIgnorerIds(userId: number): Promise<number[]> {
    const rows = await this.ignoreRepository.find({
      where: { ignoredId: Number(userId) },
      select: { ignorerId: true },
    });

    return rows.map((row) => Number(row.ignorerId));
  }

  async IgnoreUser(userId: number, targetUserId: number) {
    if (Number(userId) === Number(targetUserId)) {
      throw new BadRequestException("You can't ignore yourself.");
    }

    const target = await this.userRepository.findOne({
      where: { userId: Number(targetUserId) },
      select: { userId: true },
    });

    if (!target) {
      throw new NotFoundException('User not found.');
    }

    if (!(await this.IsIgnoring(userId, targetUserId))) {
      await this.ignoreRepository.save(
        this.ignoreRepository.create({
          ignorerId: Number(userId),
          ignoredId: Number(targetUserId),
        }),
      );
    }

    return { ignoredByMe: true };
  }

  async UnignoreUser(userId: number, targetUserId: number) {
    await this.ignoreRepository.delete({
      ignorerId: Number(userId),
      ignoredId: Number(targetUserId),
    });

    return { ignoredByMe: false };
  }

  async ListIgnored(userId: number) {
    const rows = await this.ignoreRepository.find({
      where: { ignorerId: Number(userId) },
      relations: { ignored: true },
      order: { createdAt: 'DESC' },
    });

    return rows
      .filter((row) => row.ignored)
      .map((row) => ({
        userId: row.ignored.userId,
        fullName: row.ignored.fullName,
        publicId: row.ignored.publicId,
        ignoredAt: row.createdAt,
      }));
  }

  /**
   * IDs the user blocked or was blocked by.
   */
  async GetBlockedIds(userId: number): Promise<Set<number>> {
    const rows = await this.blockRepository.find({
      where: [
        { blockerId: Number(userId) },
        { blockedId: Number(userId) },
      ],
    });

    return new Set(
      rows.map((row) =>
        row.blockerId === Number(userId) ? row.blockedId : row.blockerId,
      ),
    );
  }

  /**
   * Whether `userId` may add `targetId` to a group,
   * per the target's "who can add me" setting.
   */
  async CanAddToGroup(userId: number, targetId: number) {
    if (await this.IsBlockedEitherWay(userId, targetId)) {
      return false;
    }

    const target = await this.userRepository.findOne({
      where: { userId: Number(targetId) },
      select: { userId: true, groupSettings: true, isDeactivated: true },
    });

    if (!target || target.isDeactivated) {
      return false;
    }

    const level = this.ResolveGroupSettings(target.groupSettings).whoCanAddMe;

    if (level === 'EVERYONE') {
      return true;
    }

    if (level === 'NOBODY') {
      return false;
    }

    return this.SharesDirectChat(userId, targetId);
  }

  private async SharesDirectChat(userId: number, otherUserId: number) {
    const rows = await this.userRepository.query(
      `
        SELECT 1
        FROM "conversation_participants" a
        JOIN "conversation_participants" b
          ON a."conversationId" = b."conversationId"
        JOIN "conversations" c
          ON c."conversationId" = a."conversationId"
        WHERE a."userId" = $1 AND b."userId" = $2 AND c."type" = 'DIRECT'
        LIMIT 1
      `,
      [Number(userId), Number(otherUserId)],
    );

    return Array.isArray(rows) && rows.length > 0;
  }

  /**
   * Consume a one-time verification token issued by
   * /auth/validateUser (the password / OTP modal).
   *
   * The token must belong to `userId`, be unused and
   * unexpired. It is marked used, so each sensitive
   * action needs a fresh verification.
   */
  async VerifyActionToken(
    userId: number,
    token: unknown,
    action: string,
  ) {
    const user = await this.userRepository.findOne({
      where: { userId: Number(userId) },
      select: { userId: true, accountId: true },
    });

    if (!user) {
      throw new UnauthorizedException('Please verify it is you to continue.');
    }

    await this.VerifyAccountActionToken(user.accountId, token, action);
  }

  /**
   * The one-time token from validateUser must belong
   * to this mail account, be unused and unexpired.
   * It is used up, so each sensitive action needs a
   * fresh verification.
   */
  async VerifyAccountActionToken(
    accountId: number,
    token: unknown,
    action: string,
  ) {
    if (typeof token !== 'string' || !token) {
      throw new UnauthorizedException(
        'Please verify it is you to continue.',
      );
    }

    const record = await this.auth_repo.findOne({ where: { token } });

    if (
      !record ||
      record.used ||
      record.usedFor !== 'STEP' ||
      Number(record.accountId) !== Number(accountId) ||
      record.expiresAt < new Date()
    ) {
      throw new UnauthorizedException(
        'Verification expired or invalid. Please verify again.',
      );
    }

    record.used = true;
    record.usedFor = action.slice(0, 60);

    await this.auth_repo.save(record);
  }

  /**
   * Update the authenticated user's own profile.
   * Requires the current password. Only the fields
   * present in `body` change.
   */
  async UpdateMyProfile(
    userId: number,
    body: {
      verificationToken?: unknown;
      fullName?: unknown;
      phone?: unknown;
      address?: unknown;
      education?: unknown;
      contact?: unknown;
      privacy?: unknown;
    },
  ) {
    await this.VerifyActionToken(
      userId,
      body.verificationToken,
      'UPDATE_PROFILE',
    );

    const updates: Partial<UsersEntity> = {};

    if (body.fullName !== undefined) {
      const fullName = cleanText(body.fullName, 100);

      if (!fullName) {
        throw new BadRequestException('Name is required.');
      }

      updates.fullName = fullName;
    }

    if (body.phone !== undefined) {
      const phone =
        typeof body.phone === 'string' ? body.phone.trim() : '';

      if (phone && !/^[+\d][\d\s().-]{4,24}$/.test(phone)) {
        throw new BadRequestException('Enter a valid phone number.');
      }

      updates.phone = phone;
    }

    if (body.address !== undefined) {
      updates.address = this.CleanAddress(body.address);
    }

    if (body.education !== undefined) {
      updates.education = this.CleanEducation(body.education);
    }

    if (body.contact !== undefined) {
      updates.contact = this.CleanContact(body.contact);
    }

    if (body.privacy !== undefined) {
      updates.privacy = this.CleanPrivacy(body.privacy);
    }

    if (Object.keys(updates).length > 0) {
      await this.userRepository.update(
        { userId: Number(userId) },
        updates,
      );
    }

    return this.GetMyProfile(userId);
  }

  /**
   * Delete a chat profile of this mail account (after
   * verification). The mail account stays; browsers
   * using this profile move to another of its
   * profiles, or to "create a chat profile".
   */
  async DeleteMyAccount(
    accountId: number,
    userId: number,
    verificationToken: unknown,
  ) {
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new NotFoundException('That chat profile is not in your account.');
    }

    const user = await this.userRepository.findOne({
      where: { userId: Number(userId), accountId: Number(accountId) },
      select: { userId: true, accountId: true },
    });

    if (!user) {
      throw new NotFoundException('That chat profile is not in your account.');
    }

    await this.VerifyAccountActionToken(
      user.accountId,
      verificationToken,
      'DELETE_ACCOUNT',
    );

    await this.userRepository.delete(Number(userId));

    const fallback = await this.userRepository.findOne({
      where: { accountId: user.accountId },
      select: { userId: true },
      order: { userId: 'ASC' },
    });

    await this.ReassignSessionsFrom(
      user.accountId,
      Number(userId),
      fallback?.userId ?? null,
    );

    return { success: true, switchedTo: fallback?.userId ?? null };
  }

  /**
   * Sessions of an account that use `fromUserId` now
   * use `toUserId` (null: none). Their browsers are
   * told to reload.
   */
  async ReassignSessionsFrom(
    accountId: number,
    fromUserId: number,
    toUserId: number | null,
  ) {
    const sessions = await this.userSessionRepository.find({
      where: {
        accountId: Number(accountId),
        expiresAt: MoreThan(new Date()),
      },
      select: { sessionId: true, accountId: true, userId: true },
    });

    // The FK already cleared deleted profiles to null.
    const affected = sessions.filter(
      (session) =>
        session.userId === Number(fromUserId) || session.userId === null,
    );

    if (affected.length === 0) {
      return;
    }

    await this.userSessionRepository.update(
      affected.map((session) => session.sessionId),
      { userId: toUserId },
    );

    await this.accountRepository.update(
      { accountId: Number(accountId), lastProfileId: Number(fromUserId) },
      { lastProfileId: toUserId },
    );

    for (const session of affected) {
      this.sessionEvents.emit({
        type: 'profile_changed',
        accountId: session.accountId,
        sessionId: session.sessionId,
      });
    }
  }

  private CleanAddress(value: unknown): UserAddress | null {
    if (value === null) {
      return null;
    }

    if (typeof value !== 'object') {
      throw new BadRequestException('Invalid address.');
    }

    const raw = value as Record<string, unknown>;

    const address: UserAddress = {
      line1: cleanText(raw.line1, 200),
      line2: cleanText(raw.line2, 200),
      city: cleanText(raw.city, 100),
      state: cleanText(raw.state, 100),
      postalCode: cleanText(raw.postalCode, 20),
      country: cleanText(raw.country, 100),
    };

    return Object.values(address).some(Boolean) ? address : null;
  }

  private CleanEducation(value: unknown): UserEducation[] | null {
    if (!Array.isArray(value)) {
      throw new BadRequestException('Education must be a list.');
    }

    if (value.length > MAX_EDUCATION_ENTRIES) {
      throw new BadRequestException(
        `You can add up to ${MAX_EDUCATION_ENTRIES} education entries.`,
      );
    }

    const education: UserEducation[] = [];

    for (const item of value) {
      if (!item || typeof item !== 'object') {
        continue;
      }

      const raw = item as Record<string, unknown>;

      const institution = cleanText(raw.institution, 200);

      if (!institution) {
        throw new BadRequestException(
          'Each education entry needs a school or institution name.',
        );
      }

      const startYear = cleanYear(raw.startYear);
      const current = raw.current === true;
      const endYear = current ? null : cleanYear(raw.endYear);

      if (startYear !== null && endYear !== null && endYear < startYear) {
        throw new BadRequestException(
          `End year can't be before start year (${institution}).`,
        );
      }

      education.push({
        institution,
        degree: cleanText(raw.degree, 150),
        fieldOfStudy: cleanText(raw.fieldOfStudy, 150),
        startYear,
        endYear,
        current,
        description: cleanText(raw.description, 500),
      });
    }

    return education.length > 0 ? education : null;
  }

  private CleanContact(value: unknown): UserContact | null {
    if (value === null) {
      return null;
    }

    if (typeof value !== 'object') {
      throw new BadRequestException('Invalid contact details.');
    }

    const raw = value as Record<string, unknown>;

    const email =
      typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';

    if (
      email &&
      (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    ) {
      throw new BadRequestException('Enter a valid email address.');
    }

    const website = cleanUrl(raw.website);

    if (raw.website && !website) {
      throw new BadRequestException(
        'Website must be a valid http(s) link.',
      );
    }

    const socials: UserSocialLink[] = [];

    if (raw.socials !== undefined) {
      if (!Array.isArray(raw.socials)) {
        throw new BadRequestException('Invalid social links.');
      }

      if (raw.socials.length > MAX_SOCIAL_LINKS) {
        throw new BadRequestException(
          `You can add up to ${MAX_SOCIAL_LINKS} social links.`,
        );
      }

      for (const item of raw.socials) {
        const entry = (item ?? {}) as Record<string, unknown>;

        const platform = cleanText(entry.platform, 40);
        const url = cleanUrl(entry.url);

        if (!platform && !entry.url) {
          continue;
        }

        if (!platform || !url) {
          throw new BadRequestException(
            'Each social link needs a name and a valid http(s) link.',
          );
        }

        socials.push({ platform, url });
      }
    }

    if (!email && !website && socials.length === 0) {
      return null;
    }

    return {
      ...(email ? { email } : {}),
      website,
      socials,
    };
  }

  private CleanPrivacy(value: unknown): UserPrivacy {
    if (!value || typeof value !== 'object') {
      throw new BadRequestException('Invalid privacy settings.');
    }

    const raw = value as Record<string, unknown>;

    const privacy: UserPrivacy = { ...DEFAULT_PRIVACY };

    for (const key of Object.keys(DEFAULT_PRIVACY) as Array<
      keyof UserPrivacy
    >) {
      const level = raw[key];

      if (level === undefined) {
        continue;
      }

      if (!VISIBILITY_LEVELS.includes(level as ProfileVisibility)) {
        throw new BadRequestException(`Invalid visibility for ${key}.`);
      }

      privacy[key] = level as ProfileVisibility;
    }

    return privacy;
  }
}
