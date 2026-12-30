import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { MARKETING_DEMO_PACKS, type MarketingDemoPack } from "./create-marketing-demo-lead.dto";

export class SampleAnswerDto {
  @IsString()
  @MinLength(1)
  @MaxLength(191)
  questionId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4)
  selected!: string;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  seconds!: number;
}

/** What a visitor did in the sample since the last report. */
export class SampleProgressDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SampleAnswerDto)
  answers!: SampleAnswerDto[];

  @IsOptional()
  @IsBoolean()
  finished?: boolean;
}

export class QuerySampleVisitorsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;

  @IsOptional()
  @IsIn(MARKETING_DEMO_PACKS)
  pack?: MarketingDemoPack;

  /** Only visits of the last so many days. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3650)
  days?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}
