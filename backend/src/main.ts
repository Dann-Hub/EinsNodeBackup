import { ValidationPipe, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';

async function bootstrap() {
  // rawBody: true stashes the exact request bytes on req.rawBody alongside
  // the normal parsed body — needed so the Paystack webhook can verify its
  // HMAC signature over the bytes Paystack actually signed, not a
  // re-serialized copy of the parsed object (see payments.controller.ts).
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });
  const logger = new Logger('bootstrap');

  // Security
  app.use((helmet as unknown as () => any)());

  // --- 2. Enable cookie parser middleware ---
  app.use(cookieParser());

  // --- 3. Strict CORS configuration ---
  // When using cookies, origin cannot be '*'. It must match your Next.js URL exactly.
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true, // This is required for cookies to pass through
  });

  // API Prefix
  app.setGlobalPrefix('api');

  // Global Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  // Static Assets
  app.useStaticAssets(join(__dirname, '..', 'uploads'), {
    prefix: '/uploads/',
  });

  // Port configuration
  const port = process.env.PORT || 3001;
  await app.listen(port);

  logger.log(`Application is running on: http://localhost:${port}/api`);
}

void bootstrap();
