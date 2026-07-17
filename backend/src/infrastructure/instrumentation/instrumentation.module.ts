import { Global, Module } from '@nestjs/common';
import { ExperimentControlController } from './experiment-control.controller';
import { ExperimentControlService } from './experiment-control.service';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { StructuredLoggerService } from './structured-logger.service';
import { TraceContextService } from './trace-context.service';

@Global()
@Module({
  controllers: [MetricsController, ExperimentControlController],
  providers: [
    TraceContextService,
    StructuredLoggerService,
    MetricsService,
    ExperimentControlService,
  ],
  exports: [
    TraceContextService,
    StructuredLoggerService,
    MetricsService,
    ExperimentControlService,
  ],
})
export class InstrumentationModule {}
