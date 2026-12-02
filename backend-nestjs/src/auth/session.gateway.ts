import {
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { OnModuleDestroy } from '@nestjs/common';
import { Namespace, Socket } from 'socket.io';

import { AuthService } from './auth.service';
import { SessionEvent, SessionEventsService } from './session-events.service';

/**
 * Rooms
 *
 *   session:{id}  sockets of that session -> sign out
 *                 at once / reload on profile change.
 *   account:{id}  sockets of that mail account ->
 *                 refresh "Where you're logged in".
 */
const SESSION_ROOM = (id: number) => `session:${id}`;
const ACCOUNT_ROOM = (id: number) => `account:${id}`;

const readCookie = (header: string | undefined, name: string) => {
  if (!header) {
    return null;
  }

  for (const part of header.split(';')) {
    const index = part.indexOf('=');

    if (index === -1 || part.slice(0, index).trim() !== name) {
      continue;
    }

    const raw = part.slice(index + 1).trim();

    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  return null;
};

/**
 * Live login / logout updates. Separate namespace
 * from chat, so these sockets don't affect presence.
 */
@WebSocketGateway({
  namespace: '/sessions',
  cors: { origin: true, credentials: true },
})
export class SessionGateway
  implements OnGatewayInit, OnGatewayConnection, OnModuleDestroy
{
  @WebSocketServer()
  server: Namespace;

  private unsubscribe: (() => void) | null = null;

  constructor(
    private readonly authService: AuthService,
    private readonly sessionEvents: SessionEventsService,
  ) {}

  afterInit() {
    this.unsubscribe = this.sessionEvents.subscribe((event) =>
      this.dispatch(event),
    );
  }

  onModuleDestroy() {
    this.unsubscribe?.();
  }

  async handleConnection(socket: Socket) {
    try {
      const token = readCookie(socket.handshake.headers.cookie, 'access_token');

      if (!token) {
        return;
      }

      const session = await this.authService.findValidToken(token);

      if (session) {
        await socket.join([
          SESSION_ROOM(session.sessionId),
          ACCOUNT_ROOM(session.accountId),
        ]);
      } else {
        // Revoked while this page was closed.
        socket.emit('session_revoked', { sessionId: null });
      }
    } catch (error) {
      console.error('Session socket setup failed:', error);
      socket.disconnect(true);
    }
  }

  private dispatch(event: SessionEvent) {
    if (!this.server) {
      return;
    }

    if (event.type === 'revoked') {
      this.server
        .to(SESSION_ROOM(event.sessionId))
        .emit('session_revoked', { sessionId: event.sessionId });
    }

    if (event.type === 'profile_changed') {
      this.server
        .to(SESSION_ROOM(event.sessionId))
        .emit('profile_changed', { sessionId: event.sessionId });
    }

    this.server
      .to(ACCOUNT_ROOM(event.accountId))
      .emit('sessions_changed', { accountId: event.accountId });
  }
}
