import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Transporter } from 'nodemailer';
import * as nodemailer from 'nodemailer';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { customAlphabet } from 'nanoid';
import * as bcrypt from 'bcrypt';

import { Email_Template } from './email.template';
import { AuthOtpEntity, AuthTokenEntity } from 'src/auth/entities/auth.entity';
import { MailAccountEntity } from 'src/auth/entities/mail-account.entity';

export enum AuthLinkAction {
  VERIFY_EMAIL = 'VERIFY_EMAIL',
  VERIFY_OTP = 'VERIFY_OTP',
  RESET_PASSWORD = 'RESET_PASSWORD',
  ACCOUNT_SETUP = 'ACCOUNT_SETUP',
  CHANGE_EMAIL = 'CHANGE_EMAIL',
}

/** Emails are compared and stored lowercased. */
export const normalizeEmail = (value: unknown) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

const LINK_TTL_MS = 15 * 60 * 1000;
const OTP_TTL_MS = 15 * 60 * 1000;

const randomToken = customAlphabet(
  '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
  128,
);

const randomOtp = customAlphabet('0123456789', 6);

@Injectable()
export class MailService {
  private readonly transporter: Transporter;

  constructor(
    private configService: ConfigService,

    @InjectRepository(AuthTokenEntity)
    private tokenRepository: Repository<AuthTokenEntity>,

    @InjectRepository(MailAccountEntity)
    private accountRepository: Repository<MailAccountEntity>,

    @InjectRepository(AuthOtpEntity)
    private otpRepository: Repository<AuthOtpEntity>,
  ) {
    this.transporter = nodemailer.createTransport({
      host: this.configService.get('EMAIL_SERVICE'),
      port: this.configService.get('EMAIL_PORT'),
      auth: {
        user: this.configService.get('EMAIL_USER'),
        pass: this.configService.get('EMAIL_PASSWORD'),
      },
    });
  }

  private frontendUrl(path: string) {
    return `${this.configService.get('FRONTEND_URL')}${path}`;
  }

  private send(to: string, subject: string, html: string) {
    return this.transporter.sendMail({
      from: this.configService.get('EMAIL_USER'),
      to,
      subject,
      html,
    });
  }

  private async findAccount(email: unknown) {
    const account = await this.accountRepository.findOne({
      where: { email: normalizeEmail(email) },
    });

    if (!account) {
      throw new NotFoundException('No account uses this email.');
    }

    return account;
  }

  /**
   * Email verification or password reset link for
   * an existing mail account.
   */
  async Send_Link(
    to: string,
    action: AuthLinkAction.VERIFY_EMAIL | AuthLinkAction.RESET_PASSWORD,
  ) {
    const account = await this.findAccount(to);

    if (action === AuthLinkAction.VERIFY_EMAIL && account.isEmailVerified) {
      return { success: true, message: 'Email is already verified.' };
    }

    const token = randomToken();

    await this.tokenRepository.save({
      accountId: account.accountId,
      token,
      usedFor: action,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + LINK_TTL_MS),
      used: false,
    });

    await this.send(
      account.email,
      action === AuthLinkAction.RESET_PASSWORD
        ? 'Reset your password'
        : 'Confirm your email',
      await Email_Template({
        action,
        link: this.frontendUrl(`/verify/${token}`),
      }),
    );

    return {
      success: true,
      message:
        action === AuthLinkAction.VERIFY_EMAIL
          ? 'Verification email sent'
          : 'Password reset email sent',
    };
  }

  /** "Set your password" link for a new account. */
  async SendAccountSetupLink(to: string, token: string, expiresIn: string) {
    await this.send(
      to,
      'Set up your Messenger account',
      await Email_Template({
        action: 'ACCOUNT_SETUP',
        link: this.frontendUrl(`/setup/${token}`),
        expiresIn,
      }),
    );
  }

  /** Confirmation link sent to a new sign-in email. */
  async SendEmailChangeLink(to: string, token: string, expiresIn: string) {
    await this.send(
      to,
      'Confirm your new email',
      await Email_Template({
        action: 'CHANGE_EMAIL',
        link: this.frontendUrl(`/verify/${token}`),
        expiresIn,
      }),
    );
  }

  /** Heads-up to the old address after an email change. */
  async SendEmailChangedNotice(oldEmail: string, newEmail: string) {
    await this.send(
      oldEmail,
      'Your sign-in email was changed',
      await Email_Template({
        action: 'EMAIL_CHANGED',
        detail: `It is now ${newEmail}.`,
      }),
    );
  }

  /** One-time code for "verify it's you" / password reset. */
  async send_otp(to: string, action: AuthLinkAction) {
    const account = await this.findAccount(to);
    const otp = randomOtp();

    await this.otpRepository.save({
      accountId: account.accountId,
      otpHash: await bcrypt.hash(otp, await bcrypt.genSalt(10)),
      usedFor: action,
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
      createdAt: new Date(),
    });

    await this.send(
      account.email,
      'Your verification code',
      await Email_Template({ action: AuthLinkAction.VERIFY_OTP, otp }),
    );

    return { success: true };
  }
}
