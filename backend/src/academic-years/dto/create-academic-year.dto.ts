import { IsString } from 'class-validator';

export class CreateAcademicYearDto {
  @IsString()
  name: string;
}
