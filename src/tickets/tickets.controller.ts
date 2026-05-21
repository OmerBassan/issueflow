import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Auditable } from '../audit-log/decorators/auditable.decorator';
import { AuditAction } from '../audit-log/enums/audit-action.enum';
import { AuditEntityType } from '../audit-log/enums/audit-entity-type.enum';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { AddDependencyDto } from './dto/add-dependency.dto';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { ImportTicketsDto } from './dto/import-tickets.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { TicketsService } from './tickets.service';

@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  // NOTE: static paths (/deleted, /export, /import) MUST be declared before
  // /:ticketId so the ParseIntPipe on the param route does not swallow them.
  @Get('deleted')
  @Roles(Role.ADMIN)
  findDeleted(@Query('projectId', ParseIntPipe) projectId: number) {
    return this.ticketsService.findDeleted(projectId);
  }

  @Get('export')
  @Header('Content-Type', 'text/csv')
  async exportCsv(
    @Query('projectId', ParseIntPipe) projectId: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="tickets-project-${projectId}.csv"`,
    );
    return this.ticketsService.exportCsv(projectId);
  }

  @HttpCode(200)
  @Post('import')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10_000_000 } }))
  importCsv(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: ImportTicketsDto,
  ) {
    if (!file) {
      throw new BadRequestException('Missing multipart field "file"');
    }
    return this.ticketsService.importCsv(dto.projectId, file.buffer);
  }

  @Get()
  findByProject(@Query('projectId', ParseIntPipe) projectId: number) {
    return this.ticketsService.findByProject(projectId);
  }

  @Get(':ticketId')
  findOne(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.ticketsService.findOne(ticketId);
  }

  @HttpCode(200)
  @Post()
  @Auditable({ entityType: AuditEntityType.TICKET })
  create(@Body() dto: CreateTicketDto) {
    return this.ticketsService.create(dto);
  }

  @HttpCode(200)
  @Patch(':ticketId')
  @Auditable({ entityType: AuditEntityType.TICKET })
  update(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Body() dto: UpdateTicketDto,
  ) {
    return this.ticketsService.update(ticketId, dto);
  }

  @HttpCode(200)
  @Delete(':ticketId')
  @Auditable({ entityType: AuditEntityType.TICKET })
  remove(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.ticketsService.softDelete(ticketId);
  }

  @HttpCode(200)
  @Post(':ticketId/restore')
  @Roles(Role.ADMIN)
  @Auditable({ entityType: AuditEntityType.TICKET, action: AuditAction.RESTORE })
  restore(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.ticketsService.restore(ticketId);
  }

  @HttpCode(200)
  @Post(':ticketId/dependencies')
  @Auditable({ entityType: AuditEntityType.TICKET, action: AuditAction.UPDATE })
  addDependency(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Body() dto: AddDependencyDto,
  ) {
    return this.ticketsService.addDependency(ticketId, dto.blockedBy);
  }

  @Get(':ticketId/dependencies')
  listDependencies(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.ticketsService.listDependencies(ticketId);
  }

  @HttpCode(200)
  @Delete(':ticketId/dependencies/:blockerId')
  @Auditable({ entityType: AuditEntityType.TICKET, action: AuditAction.UPDATE })
  removeDependency(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('blockerId', ParseIntPipe) blockerId: number,
  ) {
    return this.ticketsService.removeDependency(ticketId, blockerId);
  }
}
