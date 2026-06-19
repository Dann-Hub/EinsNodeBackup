import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { Transform, TransformFnParams } from 'class-transformer';

export class LoginDto {
  @IsEmail()
  @IsNotEmpty()
  // Upgrade: Automatically cleans up sloppy auto-fills so users aren't locked out
  @Transform(({ value }: TransformFnParams) =>
    typeof value === 'string' ? value.toLowerCase().trim() : (value as unknown),
  )
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}
