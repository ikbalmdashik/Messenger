import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CookieOptions, Request, Response } from 'express';

import { AuthService, ValidateLinkOptions } from './auth.service';
import { AccountService } from './account.service';
import { LoginDto } from './dto/create-auth.dto';
import { ResetPasswordDto } from './dto/update-auth.dto';
import { JwtAuthGuard } from './auth.guard';
import { AuthenticatedRequest } from './interfaces/authenticated-request.interface';
import { AuthLinkAction, MailService } from 'src/mailer/mail.service';

/**
 * Same attributes for setting and clearing,
 * otherwise browsers may keep the old cookie.
 */
const AUTH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'none',
  path: '/',
};

const ACCESS_TOKEN_MAX_AGE = 1 * 24 * 60 * 60 * 1000;

const setAccessToken = (response: Response, token: string) => {
  response.cookie('access_token', token, {
    ...AUTH_COOKIE_OPTIONS,
    maxAge: ACCESS_TOKEN_MAX_AGE,
  });
};

const clientInfo = (request: Request) => {
  const forwarded = request.headers['x-forwarded-for'];

  return {
    userAgent: request.headers['user-agent'],
    ipAddress:
      (Array.isArray(forwarded) ? forwarded[0] : forwarded)
        ?.split(',')[0]
        ?.trim() || request.ip,
  };
};

/** The chat profile in use; endpoints about a profile need one. */
const profileId = (request: AuthenticatedRequest) => {
  const userId = Number(request.user?.userId);

  if (!Number.isInteger(userId) || userId <= 0) {
    throw new ForbiddenException('Create a chat profile first.');
  }

  return userId;
};

const accountId = (request: AuthenticatedRequest) => Number(request.user.accountId);

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly accountService: AccountService,
    private readonly mailService: MailService,
  ) {}

  /* ==========================================================
     SIGN IN / CREATE ACCOUNT (public)
  ========================================================== */

  /** Login page, step 1: is there an account for this email? */
  @Post('/lookupEmail')
  lookupEmail(@Body('email') email: unknown) {
    return this.accountService.LookupEmail(email);
  }

  /** "Create account": email a link to set a password. */
  @Post('/requestSetup')
  requestSetup(@Body('email') email: unknown) {
    return this.accountService.RequestSetup(email);
  }

  @Post('/setupInfo')
  setupInfo(@Body('token') token: unknown) {
    return this.accountService.GetSetupInfo(token);
  }

  /** Set the password from the setup link; signs in. */
  @Post('/completeSetup')
  async completeSetup(
    @Body('token') token: unknown,
    @Body('password') password: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.accountService.CompleteSetup(
      token,
      password,
      clientInfo(request),
    );

    setAccessToken(response, result.access_token);

    return { needsProfile: result.needsProfile, userId: result.userId };
  }

  /** Password or emailed code -> one-time step token. */
  @Post('/validateUser')
  validateUser(@Body() loginDto: LoginDto) {
    return this.authService.validateUser(loginDto);
  }

  /** Step token -> session cookie. */
  @Post('/login')
  async login(
    @Body('token') token: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    // A previous session in this browser ends here.
    const previous = request.cookies?.access_token;

    const result = await this.authService.validateTokenAndLogin(
      token,
      clientInfo(request),
    );

    if (previous) {
      await this.authService.logout(previous).catch(() => undefined);
    }

    setAccessToken(response, result.access_token);

    return { needsProfile: result.needsProfile, userId: result.userId };
  }

  /** Not guarded, so an expired session can still be cleared. */
  @Post('/logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = request.cookies?.access_token;

    if (token) {
      await this.authService.logout(token);
    }

    response.clearCookie('access_token', AUTH_COOKIE_OPTIONS);

    return {
      success: true,
      message: token ? 'Logged out successfully' : 'Already logged out',
    };
  }

  @Post('/sendEmailVerifyLink')
  sendEmailVerifyLink(@Body('email') email: string) {
    return this.mailService.Send_Link(email, AuthLinkAction.VERIFY_EMAIL);
  }

  @Post('/sendPasswordResetLink')
  sendPasswordResetLink(@Body('email') email: string) {
    return this.mailService.Send_Link(email, AuthLinkAction.RESET_PASSWORD);
  }

  @Post('/sendOtp')
  sendOtp(@Body('email') email: string) {
    return this.mailService.send_otp(email, AuthLinkAction.VERIFY_OTP);
  }

  /** What an emailed link is for (does not use it). */
  @Post('/linkInfo')
  linkInfo(@Body('token') token: unknown) {
    return this.authService.LinkInfo(token);
  }

  /** Links from emails: confirm email, reset password, new email. */
  @Post('/validateLink')
  validateLink(@Body() option: ValidateLinkOptions) {
    if (!option?.token) {
      throw new BadRequestException('Token is required');
    }

    return this.authService.validateLink(option);
  }

  /** Forgot password (after the emailed code). */
  @Post('/resetPassword')
  resetPassword(@Body() dto: ResetPasswordDto) {
    if (!dto?.token || !dto?.newPassword) {
      throw new BadRequestException('Token and password are required.');
    }

    return this.authService.change_password(dto.token, dto.newPassword);
  }

  /* ==========================================================
     WHO IS SIGNED IN
  ========================================================== */

  @UseGuards(JwtAuthGuard)
  @Post('/getUserByToken')
  getUserByToken(@Req() request: Request) {
    const token = request.cookies?.access_token;

    if (!token) {
      throw new UnauthorizedException('Authentication cookie not found');
    }

    return this.authService.getUserByToken(token);
  }

  /* ==========================================================
     MAIL ACCOUNT (email, password, devices)
  ========================================================== */

  @UseGuards(JwtAuthGuard)
  @Post('/account')
  account(@Req() request: AuthenticatedRequest) {
    return this.accountService.GetAccount(accountId(request));
  }

  @UseGuards(JwtAuthGuard)
  @Post('/account/changeEmail')
  changeEmail(
    @Req() request: AuthenticatedRequest,
    @Body('newEmail') newEmail: unknown,
    @Body('verificationToken') verificationToken: unknown,
  ) {
    return this.accountService.RequestEmailChange(
      accountId(request),
      newEmail,
      verificationToken,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('/account/changePassword')
  changePassword(
    @Req() request: AuthenticatedRequest,
    @Body('verificationToken') verificationToken: unknown,
    @Body('newPassword') newPassword: unknown,
  ) {
    return this.accountService.ChangePassword(
      accountId(request),
      verificationToken,
      newPassword,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('/sessions')
  sessions(@Req() request: AuthenticatedRequest) {
    return this.authService.ListSessions(
      accountId(request),
      request.cookies?.access_token,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('/sessions/revoke')
  revokeSession(
    @Req() request: AuthenticatedRequest,
    @Body('sessionId') sessionId: number,
    @Body('verificationToken') verificationToken: unknown,
  ) {
    return this.authService.RevokeSession(
      accountId(request),
      Number(sessionId),
      verificationToken,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('/sessions/revokeOthers')
  revokeOtherSessions(
    @Req() request: AuthenticatedRequest,
    @Body('verificationToken') verificationToken: unknown,
  ) {
    return this.authService.RevokeOtherSessions(
      accountId(request),
      request.cookies?.access_token,
      verificationToken,
    );
  }

  /* ==========================================================
     CHAT PROFILES
  ========================================================== */

  @UseGuards(JwtAuthGuard)
  @Post('/profiles')
  profiles(@Req() request: AuthenticatedRequest) {
    return this.accountService.ListProfiles(
      accountId(request),
      request.user.userId ?? null,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('/profiles/create')
  createProfile(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: { fullName?: unknown; username?: unknown; verificationToken?: unknown },
  ) {
    return this.accountService.CreateProfile(
      accountId(request),
      request.user.sessionId,
      body,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('/profiles/switch')
  switchProfile(
    @Req() request: AuthenticatedRequest,
    @Body('userId') userId: unknown,
  ) {
    return this.accountService.SwitchProfile(
      accountId(request),
      request.user.sessionId,
      userId,
    );
  }

  /** Get a one-time code to move a profile to another account. */
  @UseGuards(JwtAuthGuard)
  @Post('/profiles/transfer/start')
  startTransfer(
    @Req() request: AuthenticatedRequest,
    @Body('userId') userId: unknown,
    @Body('verificationToken') verificationToken: unknown,
  ) {
    return this.accountService.StartTransfer(
      accountId(request),
      userId,
      verificationToken,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('/profiles/transfer/cancel')
  cancelTransfer(
    @Req() request: AuthenticatedRequest,
    @Body('userId') userId: unknown,
  ) {
    return this.accountService.CancelTransfer(accountId(request), userId);
  }

  /** Enter a code from another account: that profile moves here. */
  @UseGuards(JwtAuthGuard)
  @Post('/profiles/transfer/claim')
  claimTransfer(
    @Req() request: AuthenticatedRequest,
    @Body('code') code: unknown,
  ) {
    return this.accountService.ClaimTransfer(
      accountId(request),
      request.user.sessionId,
      code,
    );
  }

  /* ==========================================================
     USERNAME
  ========================================================== */

  @UseGuards(JwtAuthGuard)
  @Post('/username/check')
  checkUsername(
    @Req() request: AuthenticatedRequest,
    @Body('username') username: unknown,
  ) {
    return this.accountService.CheckUsername(username, request.user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('/username/suggest')
  suggestUsername(@Body('seed') seed: unknown) {
    return this.accountService.SuggestUsername(seed);
  }

  @UseGuards(JwtAuthGuard)
  @Post('/username/update')
  updateUsername(
    @Req() request: AuthenticatedRequest,
    @Body('username') username: unknown,
    @Body('verificationToken') verificationToken: unknown,
  ) {
    return this.accountService.UpdateUsername(
      profileId(request),
      username,
      verificationToken,
    );
  }

  /* ==========================================================
     THE CHAT PROFILE IN USE
  ========================================================== */

  @UseGuards(JwtAuthGuard)
  @Post('/myProfile')
  myProfile(@Req() request: AuthenticatedRequest) {
    return this.authService.GetMyProfile(profileId(request));
  }

  /**
   * Requires a one-time `verificationToken` from
   * /auth/validateUser; nothing changes without it.
   */
  @UseGuards(JwtAuthGuard)
  @Post('/updateMyProfile')
  updateMyProfile(
    @Req() request: AuthenticatedRequest,
    @Body()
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
    return this.authService.UpdateMyProfile(profileId(request), {
      verificationToken: body?.verificationToken,
      fullName: body?.fullName,
      phone: body?.phone,
      address: body?.address,
      education: body?.education,
      contact: body?.contact,
      privacy: body?.privacy,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Post('/reactivateMyAccount')
  reactivateMyAccount(
    @Req() request: AuthenticatedRequest,
    @Body('verificationToken') verificationToken: unknown,
  ) {
    return this.authService.ReactivateMyAccount(
      profileId(request),
      verificationToken,
    );
  }

  /**
   * Deletes a chat profile of this mail account: the
   * one in `userId`, else the one in use. The mail
   * account stays.
   */
  @UseGuards(JwtAuthGuard)
  @Post('/deleteMyAccount')
  deleteMyAccount(
    @Req() request: AuthenticatedRequest,
    @Body('verificationToken') verificationToken: unknown,
    @Body('userId') userId: unknown,
  ) {
    const target =
      userId === undefined || userId === null
        ? profileId(request)
        : Number(userId);

    return this.authService.DeleteMyAccount(
      accountId(request),
      target,
      verificationToken,
    );
  }

  /** Deactivating signs out the browsers using this profile. */
  @UseGuards(JwtAuthGuard)
  @Post('/deactivateMyAccount')
  async deactivateMyAccount(
    @Req() request: AuthenticatedRequest,
    @Body('verificationToken') verificationToken: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.DeactivateMyAccount(
      profileId(request),
      verificationToken,
    );

    response.clearCookie('access_token', AUTH_COOKIE_OPTIONS);

    return result;
  }

  @UseGuards(JwtAuthGuard)
  @Post('/groupSettings')
  groupSettings(@Req() request: AuthenticatedRequest) {
    return this.authService.GetGroupSettings(profileId(request));
  }

  @UseGuards(JwtAuthGuard)
  @Post('/updateGroupSettings')
  updateGroupSettings(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: {
      verificationToken?: unknown;
      defaults?: unknown;
      whoCanAddMe?: unknown;
    },
  ) {
    return this.authService.UpdateGroupSettings(profileId(request), {
      verificationToken: body?.verificationToken,
      defaults: body?.defaults,
      whoCanAddMe: body?.whoCanAddMe,
    });
  }

  /* ==========================================================
     PUBLIC PROFILES / SEARCH
  ========================================================== */

  @Post('/searchByPublicId')
  searchUsers(@Body('publicId') publicId: string) {
    return this.authService.searchByPublicId(publicId);
  }

  /**
   * Public, but the viewer (if signed in) decides
   * which privacy-restricted sections are shown.
   */
  @Post('/getUserByPublicId')
  async GetDataByPublicId(
    @Body('publicId') publicId: string,
    @Req() request: Request,
  ) {
    const token = request.cookies?.access_token;

    const session = token
      ? await this.authService.findValidToken(token)
      : null;

    return this.authService.GetDataByPublicId(
      publicId,
      session?.userId ?? null,
    );
  }
}
