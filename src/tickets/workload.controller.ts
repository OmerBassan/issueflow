import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { TicketsService } from './tickets.service';

// Lives under /projects/:projectId/workload per spec, but the aggregation is
// a tickets query — keeping it in TicketsModule avoids a circular dep with
// ProjectsModule (which Tickets already imports).
@Controller('projects/:projectId/workload')
export class WorkloadController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  workload(@Param('projectId', ParseIntPipe) projectId: number) {
    return this.ticketsService.getProjectWorkload(projectId);
  }
}
