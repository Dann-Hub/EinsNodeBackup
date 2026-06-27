import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class CreateAcademicYearDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{4}\/\d{4}$/, {
    message: 'Academic year must be in the format YYYY/YYYY (e.g., 2026/2027)',
  })
  name: string;
}
