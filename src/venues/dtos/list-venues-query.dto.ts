import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { toBoolean, trimString } from '../../common/transformers/query-transformers';

export class ListVenuesQueryDto {
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'El filtro active debe ser true o false' })
  active?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'El filtro all debe ser true o false' })
  all?: boolean;

  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'El filtro nombre debe ser un texto' })
  @MaxLength(120, {
    message: 'El filtro nombre no puede superar los 120 caracteres',
  })
  name?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'El filtro ciudad debe ser un texto' })
  @MaxLength(100, {
    message: 'El filtro ciudad no puede superar los 100 caracteres',
  })
  city?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El filtro parentVenueId debe ser un número entero' })
  @IsPositive({ message: 'El filtro parentVenueId debe ser un id positivo' })
  parentVenueId?: number;
}
