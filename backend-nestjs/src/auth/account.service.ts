import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { customAlphabet } from 'nanoid';

import {
  AuthTokenEntity,
  UsersEntity,
  UserSessionEntity,
} from './entities/auth.entity';
import { MailAccountEntity } from './entities/mail-account.entity';
import { AuthService, RESERVED_PUBLIC_IDS } from './auth.service';
import { SessionEventsService } from './session-events.service';
import {
  AuthLinkAction,
  MailService,
  normalizeEmail,
} from '@/mailer/mail.service';

const SETUP_TTL_MINUTES = 30;
const CHANGE_EMAIL_TTL_MINUTES = 30;
const TRANSFER_TTL_MINUTES = 15;
/** Don't send another setup email to the same address sooner. */
const SETUP_RESEND_MS = 60 * 1000;
const MAX_PROFILES_PER_ACCOUNT = 10;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Usernames: 3–30 chars, lowercase letters, digits,
 * "." and "_", starting with a letter or digit.
 */
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._]{2,29}$/;

const linkToken = customAlphabet(
  '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
  96,
);

/** Easy to read aloud / type: no 0/O, 1/I. */
const transferCode = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 8);

type ClientInfo = { userAgent?: string; ipAddress?: string };

@Injectable()
export class AccountService {
  constructor(
    @InjectRepository(MailAccountEntity)
    private readonly accountRepository: Repository<MailAccountEntity>,

    @InjectRepository(UsersEntity)
    private readonly userRepository: Repository<UsersEntity>,

    @InjectRepository(UserSessionEntity)
    private readonly sessionRepository: Repository<UserSessionEntity>,

    @InjectRepository(AuthTokenEntity)
    private readonly tokenRepository: Repository<AuthTokenEntity>,

    private readonly authService: AuthService,
    private readonly mailService: MailService,
    private readonly sessionEvents: SessionEventsService,
  ) {}

  /* ==========================================================
     SIGN-IN LOOKUP + ACCOUNT SETUP
  ========================================================== */

  /** What the login page shows next for an email. */
  async LookupEmail(email: unknown) {
    const normalized = normalizeEmail(email);

    if (!EMAIL_PATTERN.test(normalized)) {
      throw new BadRequestException('Enter a valid email address.');
    }

    const account = await this.authService.FindAccountByEmail(normalized);

    return {
      email: normalized,
      exists: Boolean(account),
      hasPassword: Boolean(account?.password),
    };
  }

  /**
   * "Create account": email a link to set a password.
   * Also used when an account exists but never got a
   * password. An account with a password is refused
   * (sign in or reset the password instead).
   */
  async RequestSetup(email: unknown) {
    const normalized = normalizeEmail(email);

    if (!EMAIL_PATTERN.test(normalized)) {
      throw new BadRequestException('Enter a valid email address.');
    }

    const account = await this.authService.FindAccountByEmail(normalized);

    if (account?.password) {
      throw new ConflictException(
        'This email already has an account. Sign in, or use "Forgot password".',
      );
    }

    const recent = await this.tokenRepository.findOne({
      where: {
        email: normalized,
        usedFor: AuthLinkAction.ACCOUNT_SETUP,
        used: false,
        createdAt: MoreThan(new Date(Date.now() - SETUP_RESEND_MS)),
      },
    });

    if (recent) {
      // Just sent one: don't flood the inbox.
      return { success: true, email: normalized };
    }

    // Earlier setup links for this email stop working.
    await this.tokenRepository.update(
      { email: normalized, usedFor: AuthLinkAction.ACCOUNT_SETUP, used: false },
      { used: true },
    );

    const token = linkToken();

    await this.tokenRepository.save({
      accountId: account?.accountId ?? null,
      email: normalized,
      token,
      usedFor: AuthLinkAction.ACCOUNT_SETUP,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + SETUP_TTL_MINUTES * 60 * 1000),
      used: false,
    });

    await this.mailService.SendAccountSetupLink(
      normalized,
      token,
      `${SETUP_TTL_MINUTES} minutes`,
    );

    return { success: true, email: normalized };
  }

  private async findSetupToken(token: unknown) {
    const record =
      typeof token === 'string' && token
        ? await this.tokenRepository.findOne({ where: { token } })
        : null;

    if (
      !record ||
      record.usedFor !== AuthLinkAction.ACCOUNT_SETUP ||
      !record.email
    ) {
      throw new NotFoundException('This setup link is not valid.');
    }

    if (record.used) {
      throw new BadRequestException('This setup link was already used.');
    }

    if (record.expiresAt < new Date()) {
      throw new BadRequestException(
        'This setup link has expired. Ask for a new one from the sign-in page.',
      );
    }

    return record;
  }

  /** For the "set your password" page. */
  async GetSetupInfo(token: unknown) {
    const record = await this.findSetupToken(token);

    return { email: record.email };
  }

  /**
   * Set the password from the setup link: creates (or
   * completes) the mail account, confirmed by the link,
   * and signs in. The next step is a chat profile.
   */
  async CompleteSetup(token: unknown, password: unknown, client: ClientInfo) {
    const record = await this.findSetupToken(token);

    this.authService.AssertPassword(password);

    const email = normalizeEmail(record.email);
    const hash = await this.authService.HashPassword(password);

    let account = await this.authService.FindAccountByEmail(email);

    if (account?.password) {
      throw new ConflictException(
        'This email already has an account. Sign in instead.',
      );
    }

    if (account) {
      account.password = hash;
      account.isEmailVerified = true;
      account = await this.accountRepository.save(account);
    } else {
      account = await this.accountRepository.save(
        this.accountRepository.create({
          email,
          password: hash,
          isEmailVerified: true,
        }),
      );
    }

    record.used = true;
    record.accountId = account.accountId;
    await this.tokenRepository.save(record);

    return this.authService.CreateSession(account, client);
  }

  /* ==========================================================
     MAIL ACCOUNT
  ========================================================== */

  async GetAccount(accountId: number) {
    const account = await this.accountRepository.findOne({
      where: { accountId: Number(accountId) },
    });

    if (!account) {
      throw new NotFoundException('Account not found.');
    }

    const profileCount = await this.userRepository.count({
      where: { accountId: account.accountId },
    });

    return {
      accountId: account.accountId,
      email: account.email,
      isEmailVerified: account.isEmailVerified,
      hasPassword: Boolean(account.password),
      profileCount,
      createdAt: account.createdAt,
    };
  }

  /**
   * Change the sign-in email: a confirmation link goes
   * to the new address; nothing changes until it is
   * clicked (see AuthService.validateLink).
   */
  async RequestEmailChange(
    accountId: number,
    newEmail: unknown,
    verificationToken: unknown,
  ) {
    const normalized = normalizeEmail(newEmail);

    if (!EMAIL_PATTERN.test(normalized)) {
      throw new BadRequestException('Enter a valid email address.');
    }

    const account = await this.accountRepository.findOne({
      where: { accountId: Number(accountId) },
    });

    if (!account) {
      throw new NotFoundException('Account not found.');
    }

    if (account.email === normalized) {
      throw new BadRequestException('That is already your sign-in email.');
    }

    if (await this.authService.FindAccountByEmail(normalized)) {
      throw new ConflictException('Another account already uses this email.');
    }

    await this.authService.VerifyAccountActionToken(
      account.accountId,
      verificationToken,
      'CHANGE_EMAIL',
    );

    await this.tokenRepository.update(
      {
        accountId: account.accountId,
        usedFor: AuthLinkAction.CHANGE_EMAIL,
        used: false,
      },
      { used: true },
    );

    const token = linkToken();

    await this.tokenRepository.save({
      accountId: account.accountId,
      email: normalized,
      token,
      usedFor: AuthLinkAction.CHANGE_EMAIL,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + CHANGE_EMAIL_TTL_MINUTES * 60 * 1000),
      used: false,
    });

    await this.mailService.SendEmailChangeLink(
      normalized,
      token,
      `${CHANGE_EMAIL_TTL_MINUTES} minutes`,
    );

    return { success: true, pendingEmail: normalized };
  }

  async ChangePassword(
    accountId: number,
    verificationToken: unknown,
    newPassword: unknown,
  ) {
    this.authService.AssertPassword(newPassword);

    await this.authService.VerifyAccountActionToken(
      accountId,
      verificationToken,
      'CHANGE_PASSWORD',
    );

    await this.accountRepository.update(
      { accountId: Number(accountId) },
      { password: await this.authService.HashPassword(newPassword) },
    );

    return { success: true };
  }

  /* ==========================================================
     USERNAMES
  ========================================================== */

  /** Why a username can't be used, or null if it can. */
  async UsernameProblem(raw: unknown, exceptUserId?: number | null) {
    const username = typeof raw === 'string' ? raw.trim().toLowerCase() : '';

    if (!USERNAME_PATTERN.test(username)) {
      return 'Use 3–30 lowercase letters, numbers, "." or "_", starting with a letter or number.';
    }

    if (RESERVED_PUBLIC_IDS.has(username)) {
      return 'That username is reserved.';
    }

    const taken = await this.userRepository
      .createQueryBuilder('user')
      .select('user.userId')
      .where('lower(user.publicId) = :username', { username })
      .getOne();

    if (taken && taken.userId !== Number(exceptUserId)) {
      return 'That username is taken.';
    }

    return null;
  }

  async CheckUsername(raw: unknown, exceptUserId?: number | null) {
    const problem = await this.UsernameProblem(raw, exceptUserId);

    return { available: problem === null, message: problem };
  }

  /** A free username based on a name or email. */
  async SuggestUsername(seed: unknown) {
    const base =
      (typeof seed === 'string' ? seed : '')
        .toLowerCase()
        .split('@')[0]
        .normalize('NFKD')
        .replace(/[^a-z0-9._]+/g, '')
        .replace(/^[._]+/, '')
        .slice(0, 20) || 'user';

    const padded = base.length < 3 ? `${base}${'user'.slice(0, 3 - base.length)}` : base;

    if (!(await this.UsernameProblem(padded))) {
      return { username: padded };
    }

    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = `${padded}${Math.floor(1000 + Math.random() * 9000)}`;

      if (!(await this.UsernameProblem(candidate))) {
        return { username: candidate };
      }
    }

    return { username: `${padded}${Date.now().toString(36)}` };
  }

  /** Change the username of the chat profile in use. */
  async UpdateUsername(
    userId: number,
    username: unknown,
    verificationToken: unknown,
  ) {
    const problem = await this.UsernameProblem(username, userId);

    if (problem) {
      throw new BadRequestException(problem);
    }

    await this.authService.VerifyActionToken(
      userId,
      verificationToken,
      'CHANGE_USERNAME',
    );

    const publicId = String(username).trim().toLowerCase();

    await this.userRepository.update({ userId: Number(userId) }, { publicId });

    return { success: true, publicId };
  }

  /* ==========================================================
     CHAT PROFILES
  ========================================================== */

  async ListProfiles(accountId: number, activeUserId: number | null) {
    const profiles = await this.userRepository.find({
      where: { accountId: Number(accountId) },
      select: {
        userId: true,
        fullName: true,
        publicId: true,
        isDeactivated: true,
        isEmailVerified: true,
      },
      order: { userId: 'ASC' },
    });

    return profiles.map((profile) => ({
      userId: profile.userId,
      fullName: profile.fullName,
      publicId: profile.publicId,
      isDeactivated: Boolean(profile.isDeactivated),
      isEmailVerified: Boolean(profile.isEmailVerified),
      isActive: profile.userId === activeUserId,
    }));
  }

  /**
   * New chat profile, opened in this session. Adding one
   * to an account that already has a profile needs a
   * fresh verification (password / OTP); the very first
   * one, right after sign-up, doesn't.
   */
  async CreateProfile(
    accountId: number,
    sessionId: number,
    body: { fullName?: unknown; username?: unknown; verificationToken?: unknown },
  ) {
    const fullName =
      typeof body?.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';

    if (!fullName) {
      throw new BadRequestException('Name is required.');
    }

    const problem = await this.UsernameProblem(body?.username);

    if (problem) {
      throw new BadRequestException(problem);
    }

    const account = await this.accountRepository.findOne({
      where: { accountId: Number(accountId) },
    });

    if (!account) {
      throw new NotFoundException('Account not found.');
    }

    const count = await this.userRepository.count({
      where: { accountId: account.accountId },
    });

    if (count >= MAX_PROFILES_PER_ACCOUNT) {
      throw new BadRequestException(
        `An account can have up to ${MAX_PROFILES_PER_ACCOUNT} chat profiles.`,
      );
    }

    // Checked last, so a bad name or username doesn't use up the token.
    if (count > 0) {
      await this.authService.VerifyAccountActionToken(
        account.accountId,
        body?.verificationToken,
        'CREATE_PROFILE',
      );
    }

    const profile = await this.userRepository.save(
      this.userRepository.create({
        accountId: account.accountId,
        fullName,
        publicId: String(body.username).trim().toLowerCase(),
        phone: '',
        role: 'USER',
        isEmailVerified: account.isEmailVerified,
      }),
    );

    await this.useProfile(account.accountId, sessionId, profile.userId);

    return { success: true, userId: profile.userId, publicId: profile.publicId };
  }

  /** Open another chat profile of this account here. */
  async SwitchProfile(accountId: number, sessionId: number, userId: unknown) {
    const profile = await this.userRepository.findOne({
      where: { userId: Number(userId), accountId: Number(accountId) },
      select: { userId: true },
    });

    if (!profile) {
      throw new NotFoundException('That chat profile is not in your account.');
    }

    await this.useProfile(Number(accountId), sessionId, profile.userId);

    return { success: true, userId: profile.userId };
  }

  private async useProfile(accountId: number, sessionId: number, userId: number) {
    await this.sessionRepository.update(
      { sessionId: Number(sessionId), accountId },
      { userId },
    );

    await this.accountRepository.update({ accountId }, { lastProfileId: userId });
  }

  /* ==========================================================
     MOVE A CHAT PROFILE TO ANOTHER MAIL ACCOUNT
     1. Owner (verified) gets a one-time code.
     2. The other account, signed in, enters the code.
  ========================================================== */

  async StartTransfer(
    accountId: number,
    userId: unknown,
    verificationToken: unknown,
  ) {
    const profile = await this.userRepository.findOne({
      where: { userId: Number(userId), accountId: Number(accountId) },
      select: { userId: true, fullName: true, publicId: true },
    });

    if (!profile) {
      throw new NotFoundException('That chat profile is not in your account.');
    }

    await this.authService.VerifyAccountActionToken(
      accountId,
      verificationToken,
      'TRANSFER_PROFILE',
    );

    // One live code per profile.
    await this.tokenRepository.update(
      { userId: profile.userId, usedFor: 'TRANSFER_PROFILE', used: false },
      { used: true },
    );

    const code = transferCode();
    const expiresAt = new Date(Date.now() + TRANSFER_TTL_MINUTES * 60 * 1000);

    await this.tokenRepository.save({
      accountId: Number(accountId),
      userId: profile.userId,
      token: `transfer:${code}`,
      usedFor: 'TRANSFER_PROFILE',
      createdAt: new Date(),
      expiresAt,
      used: false,
    });

    return {
      code,
      expiresAt,
      profile: { userId: profile.userId, fullName: profile.fullName, publicId: profile.publicId },
    };
  }

  async CancelTransfer(accountId: number, userId: unknown) {
    await this.tokenRepository.update(
      {
        accountId: Number(accountId),
        userId: Number(userId),
        usedFor: 'TRANSFER_PROFILE',
        used: false,
      },
      { used: true },
    );

    return { success: true };
  }

  /** Enter a code from another account: the profile moves here. */
  async ClaimTransfer(accountId: number, sessionId: number, rawCode: unknown) {
    const code =
      typeof rawCode === 'string' ? rawCode.trim().toUpperCase().replace(/[\s-]/g, '') : '';

    const record = code
      ? await this.tokenRepository.findOne({
          where: { token: `transfer:${code}`, usedFor: 'TRANSFER_PROFILE' },
        })
      : null;

    if (!record || record.used || record.expiresAt < new Date() || !record.userId) {
      throw new BadRequestException('That code is wrong or has expired.');
    }

    if (Number(record.accountId) === Number(accountId)) {
      throw new BadRequestException('This chat profile is already in your account.');
    }

    const [profile, target] = await Promise.all([
      this.userRepository.findOne({
        where: { userId: record.userId },
        select: { userId: true, accountId: true, fullName: true, publicId: true },
      }),
      this.accountRepository.findOne({ where: { accountId: Number(accountId) } }),
    ]);

    if (!profile || !target || profile.accountId !== record.accountId) {
      throw new BadRequestException('That code is wrong or has expired.');
    }

    const count = await this.userRepository.count({
      where: { accountId: target.accountId },
    });

    if (count >= MAX_PROFILES_PER_ACCOUNT) {
      throw new ForbiddenException(
        `An account can have up to ${MAX_PROFILES_PER_ACCOUNT} chat profiles.`,
      );
    }

    const fromAccountId = profile.accountId;

    record.used = true;
    await this.tokenRepository.save(record);

    await this.userRepository.update(
      { userId: profile.userId },
      { accountId: target.accountId, isEmailVerified: target.isEmailVerified },
    );

    // The old account's browsers stop using it.
    const fallback = await this.userRepository.findOne({
      where: { accountId: fromAccountId },
      select: { userId: true },
      order: { userId: 'ASC' },
    });

    await this.authService.ReassignSessionsFrom(
      fromAccountId,
      profile.userId,
      fallback?.userId ?? null,
    );

    // Open it here.
    await this.useProfile(target.accountId, sessionId, profile.userId);

    this.sessionEvents.emit({
      type: 'profile_changed',
      accountId: target.accountId,
      sessionId: Number(sessionId),
    });

    return {
      success: true,
      profile: { userId: profile.userId, fullName: profile.fullName, publicId: profile.publicId },
    };
  }
}
