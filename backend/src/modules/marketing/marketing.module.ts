import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../../common/prisma/prisma.module";
import { MarketingDemoController } from "./marketing-demo.controller";
import { MarketingDemoService } from "./marketing-demo.service";
import { SampleVisitorsController } from "./sample-visitors.controller";
import { SampleVisitorsService } from "./sample-visitors.service";

@Module({
  imports: [
    AuthModule,
    PrismaModule,
    JwtModule.registerAsync({
      useFactory: (config: ConfigService) => ({
        secret:
          config.get<string>("MARKETING_DEMO_JWT_SECRET") ||
          config.get<string>("JWT_SECRET"),
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [MarketingDemoController, SampleVisitorsController],
  providers: [MarketingDemoService, SampleVisitorsService],
  exports: [MarketingDemoService],
})
export class MarketingModule {}
