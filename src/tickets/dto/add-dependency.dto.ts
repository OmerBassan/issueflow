import { IsInt, Min } from 'class-validator';

export class AddDependencyDto {
  @IsInt()
  @Min(1)
  blockedBy: number;
}
