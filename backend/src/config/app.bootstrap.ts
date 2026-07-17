import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import session from 'express-session';
import type { CookieOptions } from 'express-session';
import { TypeormStore } from 'connect-typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { Request, Response } from 'express';
import { Session as SessionEntity } from '../modules/auth/entities/session.entity';
import { MetricsService } from '../infrastructure/instrumentation/metrics.service';
import { StructuredLoggerService } from '../infrastructure/instrumentation/structured-logger.service';
import { TraceContextService } from '../infrastructure/instrumentation/trace-context.service';

export async function configureApplication(
  app: INestApplication,
  options?: {
    serviceName?: string;
    withSessions?: boolean;
  },
) {
  const serviceName = options?.serviceName ?? 'backend';
  const withSessions = options?.withSessions ?? true;

  if (withSessions) {
    const dataSource = app.get(DataSource);
    const sessionRepository = dataSource.getRepository(SessionEntity);
    const sessionTtlMs = Number(
      process.env.SESSION_TTL_MS || 1000 * 60 * 60 * 24 * 7,
    );
    const sessionCookieName = process.env.SESSION_COOKIE_NAME || 'mun.sid';
    const sessionSecret = process.env.SESSION_SECRET || 'change-me-in-env';
    const sameSite =
      (process.env.SESSION_SAME_SITE as CookieOptions['sameSite']) ??
      (process.env.NODE_ENV === 'production' ? 'none' : 'lax');

    app.use(
      session({
        name: sessionCookieName,
        secret: sessionSecret,
        resave: false,
        saveUninitialized: false,
        rolling: true,
        cookie: {
          maxAge: sessionTtlMs,
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite,
        },
        store: new TypeormStore({
          cleanupLimit: 2,
          limitSubquery: false,
          ttl: Math.floor(sessionTtlMs / 1000),
        }).connect(sessionRepository),
      }),
    );
  }

  app.setGlobalPrefix('api');

  const corsOrigins = (
    process.env.CORS_ORIGIN ||
    process.env.FRONTEND_ORIGIN ||
    ''
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins.length ? corsOrigins : true,
    credentials: true,
  });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.enableShutdownHooks();

  const traceContext = app.get(TraceContextService);
  const logger = app.get(StructuredLoggerService);
  const metrics = app.get(MetricsService);

  logger.setServiceName(serviceName);
  metrics.setServiceName(serviceName);

  app.use((req: Request, res: Response, next) => {
    const startedAt = Date.now();
    const incomingTraceId = req.header('x-trace-id') || randomUUID();

    traceContext.run(
      {
        traceId: incomingTraceId,
        route: req.path,
      },
      () => {
        res.setHeader('x-trace-id', incomingTraceId);
        logger.info('request_started', {
          traceId: incomingTraceId,
          route: req.path,
          method: req.method,
        });

        res.on('finish', () => {
          const route = resolveRouteLabel(req);
          const latencyMs = Date.now() - startedAt;
          metrics.recordHttpRequest(req.method, route, res.statusCode, latencyMs);
          logger.info('request_completed', {
            traceId: incomingTraceId,
            route,
            method: req.method,
            statusCode: res.statusCode,
            latencyMs,
          });
        });

        next();
      },
    );
  });

  const port = process.env.PORT || 3000;
  await app.listen(port);
  Logger.log(
    `${serviceName} running on http://localhost:${port}/api`,
    'Bootstrap',
  );
}

function resolveRouteLabel(req: Request) {
  const routePath =
    typeof req.route?.path === 'string' ? req.route.path : undefined;

  if (routePath) {
    return `${req.baseUrl || ''}${routePath}` || req.path;
  }

  return req.path || req.originalUrl || 'unknown';
}
