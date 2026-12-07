import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsISO8601,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  ValidateNested,
} from 'class-validator';

export class MatchPositionItemDto {
  @IsOptional()
  @IsInt({ message: 'El campo pelota debe ser un número entero' })
  @IsPositive({ message: 'El campo pelota debe ser un id positivo' })
  ballId?: number;

  @IsOptional()
  @IsInt({ message: 'El campo jugador debe ser un número entero' })
  @IsPositive({ message: 'El campo jugador debe ser un id positivo' })
  playerId?: number;

  @IsNumber(
    { maxDecimalPlaces: 3 },
    {
      message:
        'El campo coordenada x debe ser un número con máximo 3 decimales',
    },
  )
  x!: number;

  @IsNumber(
    { maxDecimalPlaces: 3 },
    {
      message:
        'El campo coordenada y debe ser un número con máximo 3 decimales',
    },
  )
  y!: number;

  @IsOptional()
  @IsISO8601(
    { strict: true },
    {
      message:
        'El campo fecha de registro debe ser una fecha y hora válidas (ISO 8601)',
    },
  )
  recordedAt?: string;
}

export class RecordMatchPositionsDto {
  @IsOptional()
  @IsInt({ message: 'El campo pelota debe ser un número entero' })
  @IsPositive({ message: 'El campo pelota debe ser un id positivo' })
  ballId?: number;

  @IsOptional()
  @IsInt({ message: 'El campo jugador debe ser un número entero' })
  @IsPositive({ message: 'El campo jugador debe ser un id positivo' })
  playerId?: number;

  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 3 },
    {
      message:
        'El campo coordenada x debe ser un número con máximo 3 decimales',
    },
  )
  x?: number;

  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 3 },
    {
      message:
        'El campo coordenada y debe ser un número con máximo 3 decimales',
    },
  )
  y?: number;

  @IsOptional()
  @IsISO8601(
    { strict: true },
    {
      message:
        'El campo fecha de registro debe ser una fecha y hora válidas (ISO 8601)',
    },
  )
  recordedAt?: string;

  @IsOptional()
  @IsArray({ message: 'El campo positions debe ser un arreglo' })
  @ArrayMinSize(1, { message: 'El arreglo positions debe tener al menos un elemento' })
  @ValidateNested({ each: true })
  @Type(() => MatchPositionItemDto)
  positions?: MatchPositionItemDto[];
}
