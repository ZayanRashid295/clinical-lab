import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Request } from "express";
import {
  CreateMarketingDemoLeadDto,
  MARKETING_DEMO_PACKS,
  type MarketingDemoPack,
} from "./dto/create-marketing-demo-lead.dto";
import { SampleProgressDto } from "./dto/sample-visitors.dto";
import { MarketingDemoService } from "./marketing-demo.service";
import { SampleVisitorsService } from "./sample-visitors.service";

@ApiTags("marketing-demo")
@Controller("marketing/demo")
export class MarketingDemoController {
  constructor(
    private readonly marketingDemo: MarketingDemoService,
    private readonly visitors: SampleVisitorsService,
  ) {}

  @Post("leads")
  @ApiOperation({
    summary: "Capture a marketing lead and issue a short-lived demo pack token",
  })
  async createLead(@Body() dto: CreateMarketingDemoLeadDto, @Req() req: Request) {
    const forwarded = req.headers["x-forwarded-for"];
    const ip =
      (typeof forwarded === "string" ? forwarded.split(",")[0]?.trim() : undefined) ||
      req.ip;
    return this.marketingDemo.createLead(dto, {
      ip,
      userAgent: req.headers["user-agent"],
    });
  }

  @Get("packs/:pack/systems")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Systems and topics in a sample pack with their question counts (requires demo token)",
  })
  async getPackSystems(
    @Param("pack") pack: string,
    @Headers("authorization") authorization?: string,
  ) {
    return this.marketingDemo.getDemoSystems(this.authorize(pack, authorization).pack);
  }

  @Get("packs/:pack")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Fetch isDemo=true sample questions for a pack (requires demo token)",
  })
  async getPack(
    @Param("pack") pack: string,
    @Headers("authorization") authorization?: string,
    @Query("systems") systems?: string,
    @Query("topics") topics?: string,
  ) {
    const ids = (list?: string) => String(list ?? "").split(",").filter(Boolean);
    const visitor = this.authorize(pack, authorization);
    const sample = await this.marketingDemo.getDemoPack(visitor.pack, ids(systems), ids(topics));
    await this.visitors.recordStart(visitor.sub, sample.questions);
    return sample;
  }

  @Post("packs/:pack/progress")
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Record a visitor's answers and whether they finished (requires demo token)" })
  async recordProgress(
    @Param("pack") pack: string,
    @Body() dto: SampleProgressDto,
    @Headers("authorization") authorization?: string,
  ) {
    return this.visitors.recordProgress(this.authorize(pack, authorization).sub, dto);
  }

  private authorize(pack: string, authorization?: string) {
    if (!MARKETING_DEMO_PACKS.includes(pack as MarketingDemoPack)) {
      throw new UnauthorizedException("Unknown demo pack");
    }
    const token = authorization?.replace(/^Bearer\s+/i, "").trim();
    if (!token) throw new UnauthorizedException("Demo token required");
    return this.marketingDemo.verifyDemoToken(token, pack as MarketingDemoPack);
  }
}
