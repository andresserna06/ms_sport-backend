import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class FindTicketsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  fanId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  matchId?: number;
}
