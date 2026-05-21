import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Auditable } from '../audit-log/decorators/auditable.decorator';
import { AuditAction } from '../audit-log/enums/audit-action.enum';
import { AuditEntityType } from '../audit-log/enums/audit-entity-type.enum';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { ProjectsService } from './projects.service';

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  // NOTE: static path `/deleted` MUST be declared before `/:projectId`.
  @Get('deleted')
  @Roles(Role.ADMIN)
  findDeleted() {
    return this.projectsService.findDeleted();
  }

  @Get()
  findAll() {
    return this.projectsService.findAll();
  }

  @Get(':projectId')
  findOne(@Param('projectId', ParseIntPipe) projectId: number) {
    return this.projectsService.findOne(projectId);
  }

  @HttpCode(200)
  @Post()
  @Auditable({ entityType: AuditEntityType.PROJECT })
  create(@Body() dto: CreateProjectDto) {
    return this.projectsService.create(dto);
  }

  @HttpCode(200)
  @Patch(':projectId')
  @Auditable({ entityType: AuditEntityType.PROJECT })
  update(
    @Param('projectId', ParseIntPipe) projectId: number,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectsService.update(projectId, dto);
  }

  @HttpCode(200)
  @Delete(':projectId')
  @Auditable({ entityType: AuditEntityType.PROJECT })
  remove(@Param('projectId', ParseIntPipe) projectId: number) {
    return this.projectsService.softDelete(projectId);
  }

  @HttpCode(200)
  @Post(':projectId/restore')
  @Roles(Role.ADMIN)
  @Auditable({
    entityType: AuditEntityType.PROJECT,
    action: AuditAction.RESTORE,
  })
  restore(@Param('projectId', ParseIntPipe) projectId: number) {
    return this.projectsService.restore(projectId);
  }
}
