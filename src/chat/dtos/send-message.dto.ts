import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { trimString } from '../../common/transformers/query-transformers';
import { MESSAGE_CONTENT_MAX_LENGTH } from '../entities/message.entity';

// Payload of the `message:send` socket event.
export class SendMessageDto {
  @IsInt({ message: 'La conversación debe ser un número entero' })
  @IsPositive({ message: 'La conversación debe ser un id positivo' })
  conversationId!: number;

  @Transform(trimString)
  @IsString({ message: 'El mensaje debe ser texto' })
  @IsNotEmpty({ message: 'No se pueden enviar mensajes vacíos' })
  @MaxLength(MESSAGE_CONTENT_MAX_LENGTH, {
    message: `El mensaje no puede superar los ${MESSAGE_CONTENT_MAX_LENGTH} caracteres`,
  })
  content!: string;
}
