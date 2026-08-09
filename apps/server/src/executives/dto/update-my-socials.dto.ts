import { IsOptional, IsUrl } from 'class-validator';

// Self-service: a current executive editing the social links shown on their
// own public executive card. `@IsOptional()` also admits `null`, which is how
// a link gets cleared.
export class UpdateMySocialsDto {
  @IsOptional()
  @IsUrl()
  linkedinUrl?: string | null;

  @IsOptional()
  @IsUrl()
  xUrl?: string | null;
}
