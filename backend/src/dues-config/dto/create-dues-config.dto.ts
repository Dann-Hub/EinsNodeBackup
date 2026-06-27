import { IsNotEmpty, IsNumber, IsPositive, IsString } from 'class-validator';

export class CreateDuesConfigDto {
  @IsString()
  @IsNotEmpty()
  itemName: string; // e.g., "Membership Dues", "Building Fund", "ID Card"

  @IsNumber()
  @IsPositive()
  @IsNotEmpty()
  amount: number; // Changed to number to match @IsNumber()
}
