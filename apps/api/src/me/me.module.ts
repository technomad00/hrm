import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees/employees.module';
import { LeaveModule } from '../leave/leave.module';
import { MeController } from './me.controller';
import { MeService } from './me.service';

@Module({
  imports: [EmployeesModule, LeaveModule],
  controllers: [MeController],
  providers: [MeService],
})
export class MeModule {}
