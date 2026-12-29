import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { SetAppearanceDto } from "./dto/set-appearance.dto";
import { SiteSettingsService } from "./site-settings.service";

@ApiTags("site-settings")
@Controller("site-settings")
export class SiteSettingsController {
  constructor(private readonly siteSettings: SiteSettingsService) {}

  @Get("appearance")
  @ApiOperation({ summary: "Colour of the site for students and visitors (public)" })
  getAppearance() {
    return this.siteSettings.getAppearance();
  }

  @Put("appearance")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Change the colour of the site for students and visitors" })
  setAppearance(@Body() dto: SetAppearanceDto) {
    return this.siteSettings.setAppearance(dto.colorScheme);
  }
}
