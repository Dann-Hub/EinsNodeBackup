import { IsNotEmpty, IsString } from 'class-validator';

export class ResolveAccountDto {
  @IsString()
  @IsNotEmpty()
  accountNumber: string;

  @IsString()
  @IsNotEmpty()
  bankCode: string;
}
