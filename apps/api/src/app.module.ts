import { Module } from '@nestjs/common';
import { AccountsModule } from './accounts/accounts.module';
import { AssetsModule } from './assets/assets.module';
import { AuthModule } from './auth/auth.module';
import { EmployeesModule } from './employees/employees.module';
import { HealthController } from './health.controller';
import { LeaveModule } from './leave/leave.module';
import { OrgModule } from './org/org.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    OrgModule,
    EmployeesModule,
    AssetsModule,
    AccountsModule,
    LeaveModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
