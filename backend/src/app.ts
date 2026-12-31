import 'reflect-metadata';
import type { LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { UPLOADS } from './admin/admin-catalog.service.js';
import { AppModule } from './app.module.js';
import { config } from './config.js';
import { pipe } from './validation.js';

export async function createApp(logger?: LogLevel[]) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger, abortOnError: false });
  // nginx on the same computer passes on the visitor's address; the request limits count by it.
  app.set('trust proxy', 'loopback');
  app.use(helmet());
  app.useBodyParser('raw', { type: 'image/*', limit: '3mb' });
  app.useStaticAssets(UPLOADS, { prefix: '/photos/', index: false, maxAge: '30d' });
  app.useStaticAssets('../frontend/dist', { prefix: '/admin/' });
  app.setGlobalPrefix('v1');
  app.useGlobalPipes(pipe);
  app.enableShutdownHooks();
  if (!config.production) {
    const document = new DocumentBuilder().setTitle('Agro Dwar API').addBearerAuth().build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, document));
  }
  return app;
}
