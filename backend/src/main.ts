import { ValidationPipe, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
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

  // Security. CORP must be cross-origin: the API serves images (gallery
  // photos, member photos, receipt QR) that the gesauenr.com frontend embeds
  // from its different origin — helmet's same-origin default makes browsers
  // block those responses. Data endpoints stay protected by CORS + cookies.
  app.use(
    (helmet as unknown as (o: object) => any)({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // Behind Cloud Run's proxy, req.ip is the load balancer without this —
  // which collapses every visitor into one rate-limit bucket.
  app.set('trust proxy', true);

  // --- 2. Enable cookie parser middleware ---
  app.use(cookieParser());

  // --- 3. Strict CORS configuration ---
  // When using cookies, origin cannot be '*'. It must match your Next.js URL exactly.
  // CORS_ORIGIN accepts a comma-separated list; entries may use `*` wildcards
  // (e.g. http://192.168.*.*:3000) so LAN device testing survives DHCP handing
  // the machine a different address. Wildcard entries are compiled to regexes.
  app.enableCors({
    origin: (process.env.CORS_ORIGIN || 'http://localhost:3000')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean)
      .map((o) =>
        o.includes('*')
          ? new RegExp(
              `^${o.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.:/]+')}$`,
            )
          : o,
      ),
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

  // Port configuration
  const port = process.env.PORT || 3001;
  await app.listen(port);

  logger.log(`Application is running on: http://localhost:${port}/api`);
}

void bootstrap();
