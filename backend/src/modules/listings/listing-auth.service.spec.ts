import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetricsService } from '../../infrastructure/instrumentation/metrics.service';
import { StructuredLoggerService } from '../../infrastructure/instrumentation/structured-logger.service';
import { TraceContextService } from '../../infrastructure/instrumentation/trace-context.service';
import { ListingAuthService } from './listing-auth.service';

describe('ListingAuthService', () => {
  const makeConfig = (values: Record<string, string | undefined>) =>
    ({
      get: jest.fn((key: string) => values[key]),
    }) as unknown as ConfigService;
  const makeMetrics = () =>
    ({
      incrementAuthValidationFailure: jest.fn(),
    }) as unknown as MetricsService;
  const makeLogger = () =>
    ({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    }) as unknown as StructuredLoggerService;
  const makeTrace = () =>
    ({
      getTraceId: jest.fn(() => 'trace-123'),
      setUserId: jest.fn(),
    }) as unknown as TraceContextService;

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('falls back to local session when AUTH_SERVICE_URL is not configured', async () => {
    const service = new ListingAuthService(
      makeConfig({}),
      makeMetrics(),
      makeLogger(),
      makeTrace(),
    );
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
    const metrics = makeMetrics();
    const service = new ListingAuthService(
      makeConfig({}),
      metrics,
      makeLogger(),
      makeTrace(),
    );
    const request = {
      session: {},
      headers: {},
    } as any;

    await expect(service.authenticateRequest(request)).rejects.toThrow(
      UnauthorizedException,
    );
    expect((metrics.incrementAuthValidationFailure as jest.Mock)).toHaveBeenCalledWith(
      'local_missing_session',
    );
  });

  it('rejects remote-auth requests with no cookie', async () => {
    const metrics = makeMetrics();
    const service = new ListingAuthService(
      makeConfig({ AUTH_SERVICE_URL: 'http://localhost:3001/api' }),
      metrics,
      makeLogger(),
      makeTrace(),
    );
    const request = {
      headers: {},
    } as any;

    await expect(service.authenticateRequest(request)).rejects.toThrow(
      UnauthorizedException,
    );
    expect((metrics.incrementAuthValidationFailure as jest.Mock)).toHaveBeenCalledWith(
      'missing_cookie',
    );
  });

  it('surfaces auth-service failures as service unavailable', async () => {
    const metrics = makeMetrics();
    const service = new ListingAuthService(
      makeConfig({ AUTH_SERVICE_URL: 'http://localhost:3001/api' }),
      metrics,
      makeLogger(),
      makeTrace(),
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
    expect((metrics.incrementAuthValidationFailure as jest.Mock)).toHaveBeenCalledWith(
      'auth_service_unreachable',
    );

    fetchSpy.mockRestore();
  });

  it('rejects auth validation responses that are not authenticated', async () => {
    const metrics = makeMetrics();
    const logger = makeLogger();
    const service = new ListingAuthService(
      makeConfig({ AUTH_SERVICE_URL: 'http://localhost:3001/api' }),
      metrics,
      logger,
      makeTrace(),
    );
    const request = {
      headers: {
        cookie: 'mun.sid=test',
      },
      url: '/me/listings',
    } as any;

    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        authenticated: false,
      }),
    } as Response);

    await expect(service.authenticateRequest(request)).rejects.toThrow(
      UnauthorizedException,
    );
    expect((metrics.incrementAuthValidationFailure as jest.Mock)).toHaveBeenCalledWith(
      'response_not_authenticated',
    );
    expect((logger.warn as jest.Mock)).toHaveBeenCalledWith(
      'listing_auth_validation_failed',
      expect.objectContaining({
        reason: 'response_not_authenticated',
      }),
    );

    fetchSpy.mockRestore();
  });
});
