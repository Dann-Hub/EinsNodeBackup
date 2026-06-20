import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  IsStrongPassword,
} from 'class-validator';
import { Transform, TransformFnParams } from 'class-transformer';

export class RegisterDto {
  // --- ADDED: The identifier to find the student ---
  @IsString()
  @IsNotEmpty()
  identifier: string;

  @IsEmail()
  @IsNotEmpty()
  // Cast the fallback value to 'unknown' so we aren't returning an unsafe 'any'
  @Transform(({ value }: TransformFnParams) =>
    typeof value === 'string' ? value.toLowerCase().trim() : (value as unknown),
  )
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @IsStrongPassword({
    minLength: 8,
    minLowercase: 1,
    minUppercase: 1,
    minNumbers: 1,
    minSymbols: 1,
  })
  password: string;

  // Note: memberId has been completely removed!
}
