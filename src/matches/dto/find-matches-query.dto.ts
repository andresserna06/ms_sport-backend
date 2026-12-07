import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';
import { toBoolean } from '../../common/transformers/query-transformers';

export class FindMatchesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tournamentId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  phaseId?: number;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'El campo salesEnabled debe ser true o false' })
  salesEnabled?: boolean;
}
