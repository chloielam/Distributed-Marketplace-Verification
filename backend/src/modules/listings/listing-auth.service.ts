import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SessionData } from 'express-session';
import { AuthValidationResponse } from '../../distributed/contracts';
import { ListingRequest } from './listing-auth.types';

interface ExtendedSessionData extends SessionData {
  userId?: string;
}

@Injectable()
export class ListingAuthService {
  private readonly authServiceUrl?: string;

  constructor(private readonly config: ConfigService) {
    this.authServiceUrl = this.config
      .get<string>('AUTH_SERVICE_URL')
      ?.replace(/\/$/, '');
  }

  async authenticateRequest(request: ListingRequest) {
    if (!this.authServiceUrl) {
      return this.authenticateFromLocalSession(request);
    }

    const cookie = request.headers.cookie;
    if (!cookie) {
      throw new UnauthorizedException('Not authenticated');
    }

    const response = await fetch(`${this.authServiceUrl}/internal/auth/validate`, {
      method: 'GET',
      headers: {
        cookie,
      },
    }).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      throw new ServiceUnavailableException(
        `Auth service validation request failed: ${message}`,
      );
    });

    if (response.status === 401) {
      throw new UnauthorizedException('Not authenticated');
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Auth service validation failed with status ${response.status}`,
      );
    }

    const payload =
      (await response.json()) as AuthValidationResponse;

    if (!payload.authenticated) {
      throw new UnauthorizedException('Not authenticated');
    }

    request.authenticatedUser = payload.user;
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
      throw new UnauthorizedException('Not authenticated');
    }

    request.authenticatedUser = {
      id: userId,
      userId,
      email: '',
    };
    return request.authenticatedUser;
  }
}
