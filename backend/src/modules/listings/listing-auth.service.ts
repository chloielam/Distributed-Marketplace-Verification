import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SessionData } from 'express-session';
import { AuthValidationResponse } from '../../distributed/contracts';
import { MetricsService } from '../../infrastructure/instrumentation/metrics.service';
import { StructuredLoggerService } from '../../infrastructure/instrumentation/structured-logger.service';
import { TraceContextService } from '../../infrastructure/instrumentation/trace-context.service';
import { ListingRequest } from './listing-auth.types';

interface ExtendedSessionData extends SessionData {
  userId?: string;
}

@Injectable()
export class ListingAuthService {
  private readonly authServiceUrl?: string;

  constructor(
    private readonly config: ConfigService,
    private readonly metrics: MetricsService,
    private readonly logger: StructuredLoggerService,
    private readonly trace: TraceContextService,
  ) {
    this.authServiceUrl = this.config
      .get<string>('AUTH_SERVICE_URL')
      ?.replace(/\/$/, '');
  }

  async authenticateRequest(request: ListingRequest) {
    this.logger.info('listing_auth_validation_started', {
      route: request.originalUrl || request.url,
      method: request.method,
      outcome: this.authServiceUrl ? 'remote' : 'local',
    });

    if (!this.authServiceUrl) {
      return this.authenticateFromLocalSession(request);
    }

    const cookie = request.headers.cookie;
    if (!cookie) {
      this.metrics.incrementAuthValidationFailure('missing_cookie');
      this.logger.warn('listing_auth_validation_failed', {
        route: request.originalUrl || request.url,
        reason: 'missing_cookie',
      });
      throw new UnauthorizedException('Not authenticated');
    }

    const response = await fetch(`${this.authServiceUrl}/internal/auth/validate`, {
      method: 'GET',
      headers: {
        cookie,
        'x-trace-id': this.trace.getTraceId() || request.headers['x-trace-id']?.toString() || '',
      },
    }).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      this.metrics.incrementAuthValidationFailure('auth_service_unreachable');
      this.logger.error('listing_auth_validation_failed', {
        route: request.originalUrl || request.url,
        reason: 'auth_service_unreachable',
        outcome: 'failure',
        error: message,
      });
      throw new ServiceUnavailableException(
        `Auth service validation request failed: ${message}`,
      );
    });

    if (response.status === 401) {
      this.metrics.incrementAuthValidationFailure('unauthorized');
      this.logger.warn('listing_auth_validation_failed', {
        route: request.originalUrl || request.url,
        reason: 'unauthorized',
      });
      throw new UnauthorizedException('Not authenticated');
    }

    if (!response.ok) {
      this.metrics.incrementAuthValidationFailure('auth_service_error');
      this.logger.error('listing_auth_validation_failed', {
        route: request.originalUrl || request.url,
        reason: 'auth_service_error',
        statusCode: response.status,
      });
      throw new ServiceUnavailableException(
        `Auth service validation failed with status ${response.status}`,
      );
    }

    const payload =
      (await response.json()) as AuthValidationResponse;

    if (!payload.authenticated) {
      this.metrics.incrementAuthValidationFailure('response_not_authenticated');
      this.logger.warn('listing_auth_validation_failed', {
        route: request.originalUrl || request.url,
        reason: 'response_not_authenticated',
      });
      throw new UnauthorizedException('Not authenticated');
    }

    request.authenticatedUser = payload.user;
    this.trace.setUserId(payload.user.userId);
    this.logger.info('listing_auth_validation_succeeded', {
      route: request.originalUrl || request.url,
      userId: payload.user.userId,
      outcome: 'success',
    });
    return payload.user;
  }

  async isAuthServiceReachable() {
    if (!this.authServiceUrl) {
      return {
        mode: 'local-session',
        reachable: true,
      };
    }

    const response = await fetch(`${this.authServiceUrl}/health`, {
      method: 'GET',
    }).catch(() => null);

    return {
      mode: 'remote-auth-service',
      reachable: !!response?.ok,
    };
  }

  private authenticateFromLocalSession(request: ListingRequest) {
    const session = request.session as ExtendedSessionData | undefined;
    const userId = session?.userId;

    if (!userId) {
      this.metrics.incrementAuthValidationFailure('local_missing_session');
      this.logger.warn('listing_auth_validation_failed', {
        reason: 'local_missing_session',
      });
      throw new UnauthorizedException('Not authenticated');
    }

    request.authenticatedUser = {
      id: userId,
      userId,
      email: '',
    };
    this.trace.setUserId(userId);
    this.logger.info('listing_auth_validation_succeeded', {
      route: request.originalUrl || request.url,
      userId,
      outcome: 'local_session',
    });
    return request.authenticatedUser;
  }
}
