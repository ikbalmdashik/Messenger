import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AccountService } from './account.service';
import { AuthController } from './auth.controller';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthOtpEntity, AuthTokenEntity, UsersEntity, UserSessionEntity } from './entities/auth.entity';
import { UserBlockEntity } from './entities/user-block.entity';
import { UserIgnoreEntity } from './entities/user-ignore.entity';
import { MailAccountEntity } from './entities/mail-account.entity';
import { UserActivityOverrideEntity } from './entities/user-activity-override.entity';
import { ChatMessageEntity } from 'src/chat/entities/chat.entity';
import { MailService } from 'src/mailer/mail.service';
import { PassportModule } from '@nestjs/passport';
import { JwtStrategy } from './jwt.strategy';
import { SessionEventsService } from './session-events.service';
import { SessionGateway } from './session.gateway';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UsersEntity,
      ChatMessageEntity,
      AuthTokenEntity,
      AuthOtpEntity,
      UserSessionEntity,
      UserBlockEntity,
      UserIgnoreEntity,
      MailAccountEntity,
      UserActivityOverrideEntity,
    ]),

    PassportModule.register({
      defaultStrategy: 'jwt',
    }),

    JwtModule.register({
      secret: process.env.JWT_SECRET,
    }),

  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AccountService,
    MailService,
    JwtStrategy,
    SessionEventsService,
    SessionGateway,
  ],
  exports: [PassportModule, JwtModule, JwtStrategy, AuthService, SessionEventsService]
})
export class AuthModule {}
