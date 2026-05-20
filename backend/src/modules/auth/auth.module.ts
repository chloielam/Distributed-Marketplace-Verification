import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OtpCode } from './otp.entity';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { InternalAuthController } from './internal-auth.controller';
import { MailerService } from '../common/mailer.service';
import { ConfigModule } from '@nestjs/config';
import { Session } from './entities/session.entity';
import { UsersCoreModule } from '../users/users-core.module';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([OtpCode, Session]),
    UsersCoreModule,
  ],
  controllers: [AuthController, InternalAuthController],
  providers: [AuthService, MailerService],
  exports: [AuthService],
})
export class AuthModule {}
