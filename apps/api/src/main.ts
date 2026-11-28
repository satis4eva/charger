import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as Sentry from '@sentry/node';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { env } from './config';

async function bootstrap() {
  const e = env(); // fails fast if settings are missing
  if (e.SENTRY_DSN) Sentry.init({ dsn: e.SENTRY_DSN, environment: e.NODE_ENV, tracesSampleRate: 0.1 });

  // rawBody: needed to check payment webhook signatures
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  app.use(helmet());
  app.useBodyParser('urlencoded', { extended: false }); // Twilio SMS webhooks
  app.enableCors({ origin: e.CORS_ORIGINS.split(',').map((s) => s.trim()), credentials: true });
  app.setGlobalPrefix('v1', { exclude: ['health'] });
  app.enableShutdownHooks();

  const docs = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('Charger API').setDescription('Peer-to-peer EV charger sharing — DBS Group').setVersion('1.0').addBearerAuth().build(),
  );
  SwaggerModule.setup('docs', app, docs);

  await app.listen(e.PORT, '0.0.0.0');
  Logger.log(`Charger API on http://localhost:${e.PORT} — docs at /docs (payments: ${e.PAYMENT_PROVIDER})`, 'Bootstrap');
}

bootstrap();
