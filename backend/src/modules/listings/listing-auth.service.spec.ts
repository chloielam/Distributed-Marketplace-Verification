import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ListingAuthService } from './listing-auth.service';

describe('ListingAuthService', () => {
  const makeConfig = (values: Record<string, string | undefined>) =>
    ({
      get: jest.fn((key: string) => values[key]),
    }) as unknown as ConfigService;

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('falls back to local session when AUTH_SERVICE_URL is not configured', async () => {
    const service = new ListingAuthService(makeConfig({}));
    const request = {
      session: {
        userId: 'seller-1',
      },
      headers: {},
    } as any;

    await expect(service.authenticateRequest(request)).resolves.toMatchObject({
      userId: 'seller-1',
    });
  });

  it('rejects local requests with no session when AUTH_SERVICE_URL is not configured', async () => {
    const service = new ListingAuthService(makeConfig({}));
    const request = {
      session: {},
      headers: {},
    } as any;

    await expect(service.authenticateRequest(request)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects remote-auth requests with no cookie', async () => {
    const service = new ListingAuthService(
      makeConfig({ AUTH_SERVICE_URL: 'http://localhost:3001/api' }),
    );
    const request = {
      headers: {},
    } as any;

    await expect(service.authenticateRequest(request)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('surfaces auth-service failures as service unavailable', async () => {
    const service = new ListingAuthService(
      makeConfig({ AUTH_SERVICE_URL: 'http://localhost:3001/api' }),
    );
    const request = {
      headers: {
        cookie: 'mun.sid=test',
      },
    } as any;

    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockRejectedValue(new Error('connect ECONNREFUSED'));

    await expect(service.authenticateRequest(request)).rejects.toThrow(
      ServiceUnavailableException,
    );

    fetchSpy.mockRestore();
  });
});
