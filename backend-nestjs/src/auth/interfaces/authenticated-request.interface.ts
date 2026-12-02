import { Request } from "express";

/**
 * request.user after JwtAuthGuard.
 *
 * accountId: the signed-in mail account.
 * userId:    the chat profile in use, or null when the
 *            account has none yet (chat endpoints then
 *            refuse with "create a chat profile").
 */
export interface AuthenticatedRequest extends Request {
  user: {
    accountId: number;
    userId: number;
    sessionId: number;
  };
}
