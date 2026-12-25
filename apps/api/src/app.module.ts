import { Module } from '@nestjs/common';
import { AccountsModule } from './accounts/accounts.module';
import { AssetsModule } from './assets/assets.module';
import { AuthModule } from './auth/auth.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { EmployeesModule } from './employees/employees.module';
import { HealthController } from './health.controller';
import { LeaveModule } from './leave/leave.module';
import { MeModule } from './me/me.module';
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
    MeModule,
    DashboardModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
