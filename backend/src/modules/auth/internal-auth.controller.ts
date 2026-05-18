import { Controller, Get, Req, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import type { SessionData } from 'express-session';
import { AuthValidationResponse } from '../../distributed/contracts';
import { AuthService } from './auth.service';

interface ExtendedSessionData extends SessionData {
  userId?: string;
}

@Controller('internal/auth')
export class InternalAuthController {
  constructor(private readonly auth: AuthService) {}

  @Get('validate')
  async validateSession(@Req() req: Request): Promise<AuthValidationResponse> {
    const session = req.session as ExtendedSessionData | undefined;
    const sessionUserId = session?.userId;
    if (!sessionUserId) {
      throw new UnauthorizedException('Not authenticated');
    }

    const user = await this.auth.getSessionUser(sessionUserId);
    if (!user) {
      throw new UnauthorizedException('Not authenticated');
    }

    return {
      authenticated: true,
      user,
    };
  }
}
