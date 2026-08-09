import { IsNotEmpty, IsString } from 'class-validator';

export class GoogleLoginDto {
  /** The signed ID token ("credential") returned by Google Identity Services. */
  @IsString()
  @IsNotEmpty()
  credential: string;
}
