import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees/employees.module';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';

@Module({
  imports: [EmployeesModule],
  controllers: [AssetsController],
  providers: [AssetsService],
})
export class AssetsModule {}
