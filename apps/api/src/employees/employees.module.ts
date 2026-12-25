import { Module } from '@nestjs/common';
import { EmployeesController } from './employees.controller';
import { EmployeesExcelService } from './excel.service';
import { EmployeesService } from './employees.service';

@Module({
  controllers: [EmployeesController],
  providers: [EmployeesService, EmployeesExcelService],
  exports: [EmployeesService],
})
export class EmployeesModule {}
