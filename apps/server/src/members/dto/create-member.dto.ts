import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  IsPhoneNumber,
  IsEnum,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { Gender, MemberCategory } from '@prisma/client';

export class CreateMemberDto {
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  @IsNotEmpty()
  @IsString()
  @Length(2, 50)
  firstName: string;

  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  @IsNotEmpty()
  @IsString()
  @Length(2, 50)
  lastName: string;

  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  otherNames?: string;

  @IsOptional()
  @IsEnum(Gender, { message: 'Gender must be a valid enum value' })
  gender?: Gender;

  @IsOptional()
  @IsEmail()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim().toLowerCase() : value) as
        string | undefined,
  )
  email?: string;

  @IsOptional()
  @IsPhoneNumber('GH')
  phone?: string;

  @IsOptional()
  @IsPhoneNumber('GH')
  whatsappNumber?: string;

  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  @Length(5, 20)
  indexNumber?: string;

  // --- ADDED: Reference Number ---
  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  @Length(5, 20)
  referenceNumber?: string;

  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  department?: string;

  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  programme?: string;

  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  level?: string;

  // --- ADDED: Member Category (Optional for frontend, handled by backend) ---
  @IsOptional()
  @IsEnum(MemberCategory)
  memberCategory?: MemberCategory;
}
