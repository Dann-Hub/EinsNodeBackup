import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsStrongPassword,
  Length,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { UserRole } from '@prisma/client';

/**
 * Admin-created STAFF accounts (patrons, or additional admins). Patrons are
 * staff advisors, not members — so unlike /auth/register this creates a bare
 * User with no Member record and accepts no member identifier. MEMBER
 * accounts always come from self-registration, which claims/creates the
 * member record.
 */
export class CreateUserDto {
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  @IsEmail()
  email: string;

  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  userName: string;

  // Same strength rules as self-registration; omit to email the new staff
  // member an invite (set-password link) instead — the account is unusable
  // until they consume it, which also verifies the email for Google sign-in.
  @IsOptional()
  @IsString()
  @MinLength(8)
  @IsStrongPassword({
    minLowercase: 1,
    minUppercase: 1,
    minNumbers: 1,
    minSymbols: 1,
  })
  password?: string;

  @IsOptional()
  @IsIn([UserRole.PATRON, UserRole.ADMIN])
  role?: typeof UserRole.PATRON | typeof UserRole.ADMIN;
}
