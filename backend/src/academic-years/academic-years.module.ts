import { Module } from '@nestjs/common';
import { AcademicYearsController } from './academic-years.controller';
import { AcademicYearsService } from './academic-years.service';

import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule], // Removed the self-import bug here
  controllers: [AcademicYearsController],
  providers: [AcademicYearsService],
  exports: [AcademicYearsService], // Exported so other modules can use getActive()
})
export class AcademicYearsModule {}
