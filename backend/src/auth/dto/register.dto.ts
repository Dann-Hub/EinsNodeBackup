import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsOptional,
  IsNumber,
  MinLength,
  IsStrongPassword,
  ValidateNested,
} from 'class-validator';
import { Transform, TransformFnParams, Type } from 'class-transformer';
// import { IsMemberExists } from '../validators/member-exists.validator';

// SECURITY: every field here is explicit so that, combined with the global
// ValidationPipe({ whitelist: true }) + the @ValidateNested()/@Type() on
// RegisterDto.memberDetails below, any *unknown* nested key a caller tacks on
// (membershipStatus, isAlumni, graduationYear, photoUrl, …) is stripped before
// auth.service spreads this object into Prisma. Without @Type() class-validator
// never recurses and whitelist never runs on this nested payload, which let a
// self-registering user set arbitrary Member columns. Fields stay optional so
// this doesn't tighten the previously-lenient runtime behaviour — only names
// and unknown-key stripping change.
export class MemberDetailsDto {
  @IsString() firstName: string;
  @IsString() lastName: string;
  @IsOptional() @IsString() otherNames?: string;
  @IsOptional() @IsString() gender?: string;
  @IsOptional() @IsString() dateOfBirth?: string;
  @IsOptional() @IsString() department?: string;
  @IsOptional() @IsString() programme?: string;
  @IsOptional() @IsString() level?: string;
  @IsOptional() @IsNumber() yearAdmitted?: number;
  @IsOptional() @IsString() whatsappNumber?: string;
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

  @IsNotEmpty()
  @ValidateNested()
  @Type(() => MemberDetailsDto)
  memberDetails: MemberDetailsDto;
}
