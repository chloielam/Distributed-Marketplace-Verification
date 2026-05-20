import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import session from 'express-session';
import type { CookieOptions } from 'express-session';
import { TypeormStore } from 'connect-typeorm';
import { DataSource } from 'typeorm';
import { Session as SessionEntity } from '../modules/auth/entities/session.entity';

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

  const port = process.env.PORT || 3000;
  await app.listen(port);
  Logger.log(
    `${serviceName} running on http://localhost:${port}/api`,
    'Bootstrap',
  );
}
