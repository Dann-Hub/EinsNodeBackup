import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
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

  // Same rules as self-registration; omit to have the server generate one
  // (returned once in the response for the admin to hand over).
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long.' })
  password?: string;

  @IsOptional()
  @IsIn([UserRole.PATRON, UserRole.ADMIN])
  role?: typeof UserRole.PATRON | typeof UserRole.ADMIN;
}
