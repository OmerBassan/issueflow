import { IsInt, IsString, Min, MinLength } from 'class-validator';

export class UpdateCommentDto {
  @IsInt()
  @Min(1)
  version: number;

  @IsString()
  @MinLength(1)
  content: string;
}
