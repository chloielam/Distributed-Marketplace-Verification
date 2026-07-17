import { Injectable } from '@nestjs/common';
import { TraceContextService } from './trace-context.service';

interface LogFields {
  traceId?: string;
  route?: string;
  eventId?: string;
  userId?: string;
  statusCode?: number;
  latencyMs?: number;
  method?: string;
  outcome?: string;
  reason?: string;
  [key: string]: unknown;
}

@Injectable()
export class StructuredLoggerService {
  private serviceName = 'backend';

  constructor(private readonly trace: TraceContextService) {}

  setServiceName(serviceName: string) {
    this.serviceName = serviceName;
  }

  info(message: string, fields: LogFields = {}) {
    this.write('info', message, fields);
  }

  warn(message: string, fields: LogFields = {}) {
    this.write('warn', message, fields);
  }

  error(message: string, fields: LogFields = {}) {
    this.write('error', message, fields);
  }

  private write(level: 'info' | 'warn' | 'error', message: string, fields: LogFields) {
    const state = this.trace.getState();
    const payload = this.clean({
      timestamp: new Date().toISOString(),
      service: this.serviceName,
      level,
      traceId: fields.traceId ?? state?.traceId,
      route: fields.route ?? state?.route,
      eventId: fields.eventId ?? state?.eventId,
      userId: fields.userId ?? state?.userId,
      statusCode: fields.statusCode,
      latencyMs: fields.latencyMs,
      message,
      ...fields,
    });

    const line = JSON.stringify(payload);
    if (level === 'error') {
      console.error(line);
      return;
    }
    console.log(line);
  }

  private clean(entry: Record<string, unknown>) {
    return Object.fromEntries(
      Object.entries(entry).filter(([, value]) => value !== undefined),
    );
  }
}
