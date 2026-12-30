import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { LoggingInterceptor } from "./common/interceptors/logging.interceptor";
import { NestExpressApplication } from "@nestjs/platform-express";
import { join } from "path";
import { compressResponses } from "./common/middleware/compress.middleware";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Stripe signs the exact bytes it sends, so its messages are checked against the untouched body.
    rawBody: true,
  });

  // Large DOCX files produce sizable HTML payloads for /questions/convert-docx-to-markdown
  const bodyLimit = process.env.BODY_PARSER_LIMIT || "50mb";
  app.useBodyParser("json", { limit: bodyLimit });
  app.useBodyParser("urlencoded", { limit: bodyLimit, extended: true });

  app.use(compressResponses);

  // Serve static files from public/uploads directory
  app.useStaticAssets(join(process.cwd(), "public", "uploads"), {
    prefix: "/uploads/",
    // Uploaded files are only ever images; never let one be rendered as a page.
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    },
  });

  // Behind nginx: use the client address from X-Forwarded-For for rate limiting and logs.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  // Enable CORS
  app.enableCors({
    origin: true, // Allow all origins in development
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH", "HEAD"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Accept",
      "Origin",
      "X-Requested-With",
      "X-Review-Attempt-Secret",
    ],
    exposedHeaders: ["Authorization"],
    // Browsers ask permission before each request; let them remember the answer.
    maxAge: 7200,
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  );

  // Global logging interceptor
  app.useGlobalInterceptors(new LoggingInterceptor());

  // Swagger configuration
  const config = new DocumentBuilder()
    .setTitle("UScorly API")
    .setDescription(
      "UScorly backend API with multi-file Prisma schema"
    )
    .setVersion("1.0")
    .addBearerAuth()
    .addTag("auth", "Authentication endpoints")
    .addTag("users", "User management")
    .addTag("billing", "Subscription & billing")
    .addTag("notifications", "Notification system")
    .addTag("chat", "Chat and messaging")
    .build();

  // The API map is not published in production unless explicitly enabled.
  const swaggerEnabled =
    process.env.NODE_ENV !== "production" || process.env.ENABLE_SWAGGER === "true";
  if (swaggerEnabled) {
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup("api/docs", app, document);
  }

  const port = process.env.PORT || 43817;
  await app.listen(port);

  console.log(`🚀 Application is running on: http://localhost:${port}`);
  console.log(`📚 Swagger documentation: http://localhost:${port}/api/docs`);
}

bootstrap();
