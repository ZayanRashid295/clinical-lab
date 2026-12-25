import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsString } from "class-validator";

export class AssignCategoryDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @IsString({ each: true })
  questionIds: string[];

  @ApiProperty()
  @IsString()
  categoryId: string;

  @ApiProperty({ enum: ["add", "remove"] })
  @IsIn(["add", "remove"])
  action: "add" | "remove";
}
