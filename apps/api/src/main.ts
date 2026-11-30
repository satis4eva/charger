import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as Sentry from '@sentry/node';
import helmet from 'helmet';
import { raw } from 'express';
import { UPLOAD_DIR } from './community/uploads.controller';
import { AppModule } from './app.module';
import { OcppService } from './ocpp/ocpp';
import { env } from './config';

async function bootstrap() {
  const e = env(); // fails fast if settings are missing
  if (e.SENTRY_DSN) Sentry.init({ dsn: e.SENTRY_DSN, environment: e.NODE_ENV, tracesSampleRate: 0.1 });

  // rawBody: needed to check payment webhook signatures
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  // Photos are shown on the website's own domain, so allow cross-origin image loads.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use('/v1/uploads/local', raw({ type: 'image/*', limit: '10mb' }));
  app.useStaticAssets(UPLOAD_DIR, { prefix: '/files', maxAge: '30d', index: false });
  app.useBodyParser('urlencoded', { extended: false }); // Twilio SMS webhooks
  app.enableCors({ origin: e.CORS_ORIGINS.split(',').map((s) => s.trim()), credentials: true });
  app.setGlobalPrefix('v1', { exclude: ['health'] });
  app.enableShutdownHooks();

  const docs = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('EVShare API').setDescription('Peer-to-peer EV charger sharing — DBS Group').setVersion('1.0').addBearerAuth().build(),
  );
  SwaggerModule.setup('docs', app, docs);

  // Smart chargers (OCPP 1.6J) connect on the same port: wss://<api>/ocpp/<identity>
  app.get(OcppService).attach(app.getHttpServer());

  await app.listen(e.PORT, '0.0.0.0');
  Logger.log(`EVShare API on http://localhost:${e.PORT} — docs at /docs (payments: ${e.PAYMENT_PROVIDER})`, 'Bootstrap');
}

bootstrap();
