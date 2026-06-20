import { PartialType } from '@nestjs/mapped-types';
import { CreateDuesConfigDto } from './create-dues-config.dto';

export class UpdateDuesConfigDto extends PartialType(CreateDuesConfigDto) {}
