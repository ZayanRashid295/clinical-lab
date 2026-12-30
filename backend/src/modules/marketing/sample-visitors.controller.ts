import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { QuerySampleVisitorsDto } from "./dto/sample-visitors.dto";
import { SampleVisitorsService } from "./sample-visitors.service";

@ApiTags("marketing-demo")
@Controller("marketing/sample-visitors")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN", "SUPERADMIN")
@ApiBearerAuth()
export class SampleVisitorsController {
  constructor(private readonly visitors: SampleVisitorsService) {}

  @Get()
  @ApiOperation({ summary: "Everyone who filled in the free sample form, one row per person" })
  list(@Query() query: QuerySampleVisitorsDto) {
    return this.visitors.list(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "One visit: form details and every question" })
  detail(@Param("id") id: string) {
    return this.visitors.detail(id);
  }
}
