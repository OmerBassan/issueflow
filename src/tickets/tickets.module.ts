import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { ProjectsModule } from '../projects/projects.module';
import { UsersModule } from '../users/users.module';
import { AutoEscalationService } from './auto-escalation.service';
import { Ticket } from './ticket.entity';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { WorkloadController } from './workload.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Ticket]),
    ProjectsModule,
    UsersModule,
    AuditLogModule,
  ],
  controllers: [TicketsController, WorkloadController],
  providers: [TicketsService, AutoEscalationService],
  exports: [TicketsService],
})
export class TicketsModule {}
