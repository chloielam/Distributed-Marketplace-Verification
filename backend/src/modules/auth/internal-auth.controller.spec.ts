import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { ExperimentControlService } from '../../infrastructure/instrumentation/experiment-control.service';
import { MetricsService } from '../../infrastructure/instrumentation/metrics.service';
import { StructuredLoggerService } from '../../infrastructure/instrumentation/structured-logger.service';
import { TraceContextService } from '../../infrastructure/instrumentation/trace-context.service';
import { InternalAuthController } from './internal-auth.controller';

describe('InternalAuthController', () => {
  let controller: InternalAuthController;
  let authService: AuthService;

  const mockAuthService = {
    getSessionUser: jest.fn(),
  };
  const mockExperimentControl = {
    readState: jest.fn(() => ({
      authValidationDelayMs: 0,
      forceAuthValidationFailure: false,
    })),
    maybeDelay: jest.fn(async () => undefined),
    recordTrigger: jest.fn(),
  };
  const mockMetricsService = {
    incrementAuthValidationFailure: jest.fn(),
  };
  const mockLogger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
  const mockTrace = {
    setUserId: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [InternalAuthController],
      providers: [
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
        {
          provide: ExperimentControlService,
          useValue: mockExperimentControl,
        },
        { provide: MetricsService, useValue: mockMetricsService },
        { provide: StructuredLoggerService, useValue: mockLogger },
        { provide: TraceContextService, useValue: mockTrace },
      ],
    }).compile();

    controller = module.get<InternalAuthController>(InternalAuthController);
    authService = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns the authenticated user for a valid session', async () => {
    const user = {
      id: 'user-123',
      userId: 'user-123',
      email: 'test@mun.ca',
      firstName: 'Test',
    };
    const req = {
      session: {
        userId: 'user-123',
      },
    } as any;

    mockAuthService.getSessionUser.mockResolvedValue(user);

    await expect(controller.validateSession(req)).resolves.toEqual({
      authenticated: true,
      user,
    });
    expect(authService.getSessionUser).toHaveBeenCalledWith('user-123');
  });

  it('rejects when the session is missing', async () => {
    const req = { session: {} } as any;

    await expect(controller.validateSession(req)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(mockMetricsService.incrementAuthValidationFailure).toHaveBeenCalledWith(
      'missing_session',
    );
  });

  it('rejects when the session user cannot be resolved', async () => {
    const req = {
      session: {
        userId: 'missing-user',
      },
    } as any;

    mockAuthService.getSessionUser.mockResolvedValue(null);

    await expect(controller.validateSession(req)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(authService.getSessionUser).toHaveBeenCalledWith('missing-user');
    expect(mockMetricsService.incrementAuthValidationFailure).toHaveBeenCalledWith(
      'session_user_not_found',
    );
  });
});
