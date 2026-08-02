import { IsArray, IsString, IsNotEmpty } from 'class-validator';

export class AssignSelectiveBillDto {
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  memberIds: string[];
}
