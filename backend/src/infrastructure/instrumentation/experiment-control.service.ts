import { Injectable, NotFoundException } from '@nestjs/common';
import { MetricsService } from './metrics.service';
import { StructuredLoggerService } from './structured-logger.service';

export interface ExperimentFaultState {
  authValidationDelayMs: number;
  forceAuthValidationFailure: boolean;
  listingCreatedDuplicatePublishes: number;
  notificationProcessingDelayMs: number;
  forceNotificationProcessingFailure: boolean;
  pauseNotificationConsumer: boolean;
}

export type ExperimentFaultPatch = Partial<ExperimentFaultState>;

const DEFAULT_STATE: ExperimentFaultState = {
  authValidationDelayMs: 0,
  forceAuthValidationFailure: false,
  listingCreatedDuplicatePublishes: 0,
  notificationProcessingDelayMs: 0,
  forceNotificationProcessingFailure: false,
  pauseNotificationConsumer: false,
};

@Injectable()
export class ExperimentControlService {
  private state: ExperimentFaultState = {
    authValidationDelayMs: Number(process.env.AUTH_VALIDATION_DELAY_MS || 0),
    forceAuthValidationFailure:
      process.env.FORCE_AUTH_VALIDATION_FAILURE === 'true',
    listingCreatedDuplicatePublishes: Number(
      process.env.LISTING_CREATED_DUPLICATE_PUBLISHES || 0,
    ),
    notificationProcessingDelayMs: Number(
      process.env.NOTIFICATION_PROCESSING_DELAY_MS || 0,
    ),
    forceNotificationProcessingFailure:
      process.env.FORCE_NOTIFICATION_PROCESSING_FAILURE === 'true',
    pauseNotificationConsumer:
      process.env.PAUSE_NOTIFICATION_CONSUMER === 'true',
  };

  constructor(
    private readonly metrics: MetricsService,
    private readonly logger: StructuredLoggerService,
  ) {}

  ensureEnabled() {
    const isProduction = process.env.NODE_ENV === 'production';
    const explicitlyDisabled = process.env.ENABLE_TEST_SUPPORT === 'false';

    if (isProduction || explicitlyDisabled) {
      throw new NotFoundException();
    }
  }

  getState() {
    this.ensureEnabled();
    return this.readState();
  }

  readState() {
    return { ...this.state };
  }

  updateState(patch: ExperimentFaultPatch) {
    this.ensureEnabled();
    this.state = {
      ...this.state,
      ...patch,
    };

    for (const fault of Object.keys(patch)) {
      this.metrics.recordFaultInjection(fault, 'configured');
    }

    this.logger.warn('experiment_faults_updated', {
      faults: patch as unknown as Record<string, unknown>,
      outcome: 'configured',
    });

    return this.readState();
  }

  resetState() {
    this.ensureEnabled();
    this.state = { ...DEFAULT_STATE };
    this.metrics.recordFaultInjection('all_faults', 'reset');
    this.logger.info('experiment_faults_reset', {
      outcome: 'reset',
    });
    return this.readState();
  }

  async maybeDelay(fault: keyof ExperimentFaultState, delayMs: number) {
    if (delayMs <= 0) return;

    this.metrics.recordFaultInjection(fault, 'triggered');
    this.logger.warn('experiment_fault_delay_triggered', {
      fault,
      delayMs,
      outcome: 'triggered',
    });
    await sleep(delayMs);
  }

  recordTrigger(fault: keyof ExperimentFaultState) {
    this.metrics.recordFaultInjection(fault, 'triggered');
    this.logger.warn('experiment_fault_triggered', {
      fault,
      outcome: 'triggered',
    });
  }
}

function sleep(delayMs: number) {
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}
