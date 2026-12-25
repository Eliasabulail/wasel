import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import compression from "compression";
import helmet from "helmet";
import { AppModule } from "./app.module";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.use(helmet());
  app.use(compression());
  const production = process.env.NODE_ENV === "production";
  const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
  // Localhost origins are for local development only; in production the
  // credentialed CORS allowlist is exactly the deployed web origin.
  const origins = production
    ? [webOrigin]
    : [webOrigin, "http://localhost:3000", "http://127.0.0.1:3000"];
  app.enableCors({ origin: [...new Set(origins)], credentials: true });
  if (!production) {
    const config = new DocumentBuilder()
      .setTitle("Wasel Delivery API").setVersion("0.1.0")
      .addBearerAuth().addApiKey({ type: "apiKey", name: "x-api-key", in: "header" }, "api-key")
      .build();
    SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, config));
  }
  const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);
  await app.listen(port, "0.0.0.0");
  new Logger("Bootstrap").log(`Wasel API on port ${port} (storage: ${process.env.DATABASE_URL ? "postgres (Supabase)" : "in-memory"}${production ? "" : "; Swagger at /docs"})`);
}
void bootstrap();
