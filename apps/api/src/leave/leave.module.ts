import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees/employees.module';
import {
  LeaveBalancesController,
  LeaveRequestsController,
  LeaveTypesController,
} from './leave.controller';
import { LeaveService } from './leave.service';

@Module({
  imports: [EmployeesModule],
  controllers: [LeaveTypesController, LeaveBalancesController, LeaveRequestsController],
  providers: [LeaveService],
  exports: [LeaveService],
})
export class LeaveModule {}
