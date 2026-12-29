import { IsIn } from "class-validator";
import { STUDENT_COLORS } from "../site-settings.service";

export class SetAppearanceDto {
  @IsIn(STUDENT_COLORS)
  colorScheme: string;
}
