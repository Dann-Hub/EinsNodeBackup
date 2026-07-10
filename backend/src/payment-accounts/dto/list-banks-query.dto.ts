import { IsIn, IsOptional } from 'class-validator';

export const BANK_CHANNELS = ['mobile_money', 'bank'] as const;
export type BankChannel = (typeof BANK_CHANNELS)[number];

export class ListBanksQueryDto {
  @IsOptional()
  @IsIn(BANK_CHANNELS)
  channel?: BankChannel;
}
