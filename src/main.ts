import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import * as compression from "compression";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter";

const parseFrontendUrls = (frontendUrl: string | undefined) =>
  frontendUrl
    ?.replace(/^\[/, "")
    .replace(/\]$/, "")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean) ?? [];

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const allowedOrigins = parseFrontendUrls(process.env.FRONTEND_URL);

  app.use(helmet());
  app.use(compression());

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  const port = process.env.PORT || 3000;

  await app.listen(port);
}

bootstrap();
