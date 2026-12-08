import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { trimString } from '../../common/transformers/query-transformers';

export class StartConversationDto {
  @Transform(trimString)
  @IsString({ message: 'El correo del destinatario debe ser texto' })
  @IsNotEmpty({ message: 'El correo del destinatario es obligatorio' })
  @IsEmail({}, { message: 'El correo del destinatario no es válido' })
  @MaxLength(150, {
    message: 'El correo del destinatario no puede superar los 150 caracteres',
  })
  email!: string;
}
