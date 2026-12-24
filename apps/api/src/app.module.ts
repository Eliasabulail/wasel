import { Module } from "@nestjs/common";
import { AuthController, HealthController, PublicController, V1Controller } from "./controllers";
import { DeliveryService } from "./service";

@Module({
  controllers: [HealthController, AuthController, V1Controller, PublicController],
  providers: [DeliveryService],
})
export class AppModule {}
