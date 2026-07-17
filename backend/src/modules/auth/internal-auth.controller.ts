import { Controller, Get, Req, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import type { SessionData } from 'express-session';
import { AuthValidationResponse } from '../../distributed/contracts';
import { ExperimentControlService } from '../../infrastructure/instrumentation/experiment-control.service';
import { MetricsService } from '../../infrastructure/instrumentation/metrics.service';
import { StructuredLoggerService } from '../../infrastructure/instrumentation/structured-logger.service';
import { TraceContextService } from '../../infrastructure/instrumentation/trace-context.service';
import { AuthService } from './auth.service';

interface ExtendedSessionData extends SessionData {
  userId?: string;
}

@Controller('internal/auth')
export class InternalAuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly experiments: ExperimentControlService,
    private readonly metrics: MetricsService,
    private readonly logger: StructuredLoggerService,
    private readonly trace: TraceContextService,
  ) {}

  @Get('validate')
  async validateSession(@Req() req: Request): Promise<AuthValidationResponse> {
    const faults = this.experiments.readState();
    await this.experiments.maybeDelay(
      'authValidationDelayMs',
      faults.authValidationDelayMs,
    );

    if (faults.forceAuthValidationFailure) {
      this.metrics.incrementAuthValidationFailure('forced_failure');
      this.experiments.recordTrigger('forceAuthValidationFailure');
      this.logger.warn('auth_validation_failed', {
        route: '/api/internal/auth/validate',
        reason: 'forced_failure',
      });
      throw new UnauthorizedException('Not authenticated');
    }

    const session = req.session as ExtendedSessionData | undefined;
    const sessionUserId = session?.userId;
    if (!sessionUserId) {
      this.metrics.incrementAuthValidationFailure('missing_session');
      this.logger.warn('auth_validation_failed', {
        route: '/api/internal/auth/validate',
        reason: 'missing_session',
      });
      throw new UnauthorizedException('Not authenticated');
    }

    const user = await this.auth.getSessionUser(sessionUserId);
    if (!user) {
      this.metrics.incrementAuthValidationFailure('session_user_not_found');
      this.logger.warn('auth_validation_failed', {
        route: '/api/internal/auth/validate',
        userId: sessionUserId,
        reason: 'session_user_not_found',
      });
      throw new UnauthorizedException('Not authenticated');
    }

    this.trace.setUserId(user.userId);
    this.logger.info('auth_validation_succeeded', {
      route: '/api/internal/auth/validate',
      userId: user.userId,
      outcome: 'success',
    });

    return {
      authenticated: true,
      user,
    };
  }
}
