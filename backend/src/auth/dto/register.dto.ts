import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsOptional,
  MinLength,
  IsStrongPassword,
} from 'class-validator';
import { Transform, TransformFnParams } from 'class-transformer';
// import { IsMemberExists } from '../validators/member-exists.validator';

export class MemberDetailsDto {
  @IsString() firstName: string;
  @IsString() lastName: string;
  @IsOptional() @IsString() otherNames?: string;
  @IsString() gender: string;
  @IsString() dateOfBirth: string;
  @IsString() department: string;
  @IsString() programme: string;
  @IsString() level: string;
  @IsNotEmpty() yearAdmitted: number;
}

export class RegisterDto {
  // --- ADDED: The identifier to find the student ---
  // @IsMemberExists({ message: 'This student identifier is not recognized.' }) // <-- Add this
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

  @IsNotEmpty()
  phone: string;

  @IsNotEmpty() memberDetails: MemberDetailsDto;
}
