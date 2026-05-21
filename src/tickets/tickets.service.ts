import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { parse as parseCsv } from 'csv-parse/sync';
import { stringify as stringifyCsv } from 'csv-stringify/sync';
import {
  EntityNotFoundError,
  IsNull,
  OptimisticLockVersionMismatchError,
  Repository,
} from 'typeorm';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditAction } from '../audit-log/enums/audit-action.enum';
import { AuditActor } from '../audit-log/enums/audit-actor.enum';
import { AuditEntityType } from '../audit-log/enums/audit-entity-type.enum';
import { Role } from '../common/enums/role.enum';
import { ProjectsService } from '../projects/projects.service';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { TicketStatus } from './enums/ticket-status.enum';
import { Ticket } from './ticket.entity';
import { isValidForwardTransition } from './ticket-status.machine';

export interface WorkloadRow {
  userId: number;
  username: string;
  openTicketCount: number;
}

export interface ImportResult {
  created: number;
  failed: number;
  errors: Array<{ row: number; message: string }>;
}

const EXPORT_COLUMNS = [
  'id',
  'title',
  'description',
  'status',
  'priority',
  'type',
  'assigneeId',
] as const;

@Injectable()
export class TicketsService {
  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepo: Repository<Ticket>,
    private readonly projectsService: ProjectsService,
    private readonly usersService: UsersService,
    private readonly auditLogService: AuditLogService,
  ) {}

  findByProject(projectId: number): Promise<Ticket[]> {
    return this.ticketRepo.find({ where: { projectId } });
  }

  async findOne(id: number): Promise<Ticket> {
    const ticket = await this.ticketRepo.findOneBy({ id });
    if (!ticket) throw new NotFoundException(`Ticket ${id} not found`);
    return ticket;
  }

  async create(dto: CreateTicketDto): Promise<Ticket> {
    await this.projectsService.findOne(dto.projectId);

    const explicitAssignee = dto.assigneeId != null;
    let assigneeId: number | null = dto.assigneeId ?? null;

    if (explicitAssignee) {
      await this.usersService.findOne(assigneeId!);
    } else {
      assigneeId = await this.pickLeastLoadedDeveloper(dto.projectId);
    }

    const ticket = this.ticketRepo.create({
      ...dto,
      assigneeId,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
    });
    const saved = await this.ticketRepo.save(ticket);

    if (!explicitAssignee && saved.assigneeId != null) {
      await this.auditLogService.log({
        action: AuditAction.AUTO_ASSIGN,
        entityType: AuditEntityType.TICKET,
        entityId: saved.id,
        performedBy: null,
        actor: AuditActor.SYSTEM,
      });
    }

    return saved;
  }

  // Picks the DEVELOPER with the fewest currently-open (status != DONE,
  // not-soft-deleted) tickets in this project. Ties broken by smaller userId.
  // Returns null when no DEVELOPER users exist.
  private async pickLeastLoadedDeveloper(
    projectId: number,
  ): Promise<number | null> {
    const row = await this.ticketRepo.manager
      .createQueryBuilder(User, 'u')
      .leftJoin(
        Ticket,
        't',
        't.assigneeId = u.id AND t.projectId = :projectId AND t.status != :done AND t.deletedAt IS NULL',
        { projectId, done: TicketStatus.DONE },
      )
      .where('u.role = :role', { role: Role.DEVELOPER })
      .groupBy('u.id')
      .select('u.id', 'userId')
      .addSelect('COUNT(t.id)', 'cnt')
      .orderBy('cnt', 'ASC')
      .addOrderBy('u.id', 'ASC')
      .limit(1)
      .getRawOne<{ userId: number; cnt: string }>();
    return row ? Number(row.userId) : null;
  }

  async getProjectWorkload(projectId: number): Promise<WorkloadRow[]> {
    await this.projectsService.findOne(projectId);
    const rows = await this.ticketRepo.manager
      .createQueryBuilder(User, 'u')
      .leftJoin(
        Ticket,
        't',
        't.assigneeId = u.id AND t.projectId = :projectId AND t.status != :done AND t.deletedAt IS NULL',
        { projectId, done: TicketStatus.DONE },
      )
      .where('u.role = :role', { role: Role.DEVELOPER })
      .groupBy('u.id')
      .addGroupBy('u.username')
      .select('u.id', 'userId')
      .addSelect('u.username', 'username')
      .addSelect('COUNT(t.id)', 'openTicketCount')
      .orderBy('"openTicketCount"', 'ASC')
      .addOrderBy('u.id', 'ASC')
      .getRawMany<{ userId: number; username: string; openTicketCount: string }>();
    return rows.map((r) => ({
      userId: Number(r.userId),
      username: r.username,
      openTicketCount: Number(r.openTicketCount),
    }));
  }

  async update(id: number, dto: UpdateTicketDto): Promise<Ticket> {
    let ticket: Ticket;
    try {
      ticket = await this.ticketRepo.findOneOrFail({
        where: { id },
        lock: { mode: 'optimistic', version: dto.version },
      });
    } catch (err) {
      if (err instanceof OptimisticLockVersionMismatchError) {
        throw new ConflictException(
          `Version conflict on ticket ${id}: client sent version ${dto.version}, server is ahead`,
        );
      }
      if (err instanceof EntityNotFoundError) {
        throw new NotFoundException(`Ticket ${id} not found`);
      }
      throw err;
    }

    if (ticket.status === TicketStatus.DONE) {
      throw new BadRequestException(
        `Ticket ${id} is in DONE status and cannot be updated`,
      );
    }

    if (dto.status && dto.status !== ticket.status) {
      if (!isValidForwardTransition(ticket.status, dto.status)) {
        throw new BadRequestException(
          `Cannot transition ticket from ${ticket.status} to ${dto.status}`,
        );
      }
    }

    // ticket.status is guaranteed !== DONE here (we threw above if it was).
    // The DONE-gate fires only on the transition INTO DONE.
    if (dto.status === TicketStatus.DONE) {
      await this.assertAllBlockersDone(id);
    }

    if (dto.assigneeId != null && dto.assigneeId !== ticket.assigneeId) {
      await this.usersService.findOne(dto.assigneeId);
    }

    const { version: _ignoredVersion, dueDate, ...rest } = dto;
    Object.assign(ticket, rest);
    if (dto.priority !== undefined) {
      ticket.isOverdue = false;
    }
    if (dueDate !== undefined) {
      ticket.dueDate = dueDate ? new Date(dueDate) : null;
    }

    return this.ticketRepo.save(ticket);
  }

  async softDelete(id: number): Promise<void> {
    await this.findOne(id);
    await this.ticketRepo.softDelete(id);
  }

  async findDeleted(projectId: number): Promise<Ticket[]> {
    return this.ticketRepo
      .createQueryBuilder('t')
      .withDeleted()
      .where('t.deletedAt IS NOT NULL')
      .andWhere('t.projectId = :projectId', { projectId })
      .getMany();
  }

  async restore(id: number): Promise<void> {
    const found = await this.ticketRepo.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!found) throw new NotFoundException(`Ticket ${id} not found`);
    if (!found.deletedAt) {
      throw new BadRequestException(`Ticket ${id} is not deleted`);
    }
    await this.ticketRepo.restore(id);
  }

  async addDependency(ticketId: number, blockerId: number): Promise<void> {
    if (ticketId === blockerId) {
      throw new BadRequestException('A ticket cannot block itself');
    }
    const ticket = await this.findOne(ticketId);
    const blocker = await this.findOne(blockerId);
    if (ticket.projectId !== blocker.projectId) {
      throw new BadRequestException(
        `Tickets ${ticketId} and ${blockerId} are in different projects`,
      );
    }

    if (await this.dependencyExists(ticketId, blockerId)) {
      throw new ConflictException(
        `Dependency ${ticketId} -> ${blockerId} already exists`,
      );
    }

    if (await this.wouldCreateCycle(ticketId, blockerId)) {
      throw new BadRequestException(
        `Adding dependency ${ticketId} -> ${blockerId} would create a cycle`,
      );
    }

    await this.ticketRepo
      .createQueryBuilder()
      .relation(Ticket, 'blockedBy')
      .of(ticketId)
      .add(blockerId);
  }

  async listDependencies(
    ticketId: number,
  ): Promise<Array<{ id: number; title: string; status: TicketStatus }>> {
    await this.findOne(ticketId);
    const withBlockers = await this.ticketRepo.findOne({
      where: { id: ticketId },
      relations: ['blockedBy'],
    });
    return (withBlockers?.blockedBy ?? []).map((b) => ({
      id: b.id,
      title: b.title,
      status: b.status,
    }));
  }

  async removeDependency(ticketId: number, blockerId: number): Promise<void> {
    await this.findOne(ticketId);
    if (!(await this.dependencyExists(ticketId, blockerId))) {
      throw new NotFoundException(
        `Dependency ${ticketId} -> ${blockerId} not found`,
      );
    }
    await this.ticketRepo
      .createQueryBuilder()
      .relation(Ticket, 'blockedBy')
      .of(ticketId)
      .remove(blockerId);
  }

  private async assertAllBlockersDone(ticketId: number): Promise<void> {
    const withBlockers = await this.ticketRepo.findOne({
      where: { id: ticketId },
      relations: ['blockedBy'],
    });
    const open = (withBlockers?.blockedBy ?? []).filter(
      (b) => b.status !== TicketStatus.DONE,
    );
    if (open.length > 0) {
      const ids = open.map((b) => b.id).join(', ');
      throw new BadRequestException(
        `Cannot complete ticket ${ticketId}: blocked by [${ids}]`,
      );
    }
  }

  private async dependencyExists(
    ticketId: number,
    blockerId: number,
  ): Promise<boolean> {
    const ticket = await this.ticketRepo.findOne({
      where: { id: ticketId },
      relations: ['blockedBy'],
    });
    return (ticket?.blockedBy ?? []).some((b) => b.id === blockerId);
  }

  async exportCsv(projectId: number): Promise<string> {
    await this.projectsService.findOne(projectId);
    const tickets = await this.ticketRepo.find({
      where: { projectId },
      order: { id: 'ASC' },
    });
    const rows = tickets.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      type: t.type,
      assigneeId: t.assigneeId ?? '',
    }));
    return stringifyCsv(rows, { header: true, columns: [...EXPORT_COLUMNS] });
  }

  async importCsv(projectId: number, buffer: Buffer): Promise<ImportResult> {
    await this.projectsService.findOne(projectId);

    let records: Record<string, string>[];
    try {
      records = parseCsv(buffer, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Record<string, string>[];
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new BadRequestException(`CSV parse failed: ${msg}`);
    }

    const result: ImportResult = { created: 0, failed: 0, errors: [] };

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const lineNum = i + 2; // +1 for header, +1 for 1-based
      try {
        const dto: CreateTicketDto = {
          title: this.requireField(row, 'title', lineNum),
          description: this.requireField(row, 'description', lineNum),
          status: (row.status as CreateTicketDto['status']) || undefined,
          priority: this.requireField(
            row,
            'priority',
            lineNum,
          ) as CreateTicketDto['priority'],
          type: this.requireField(
            row,
            'type',
            lineNum,
          ) as CreateTicketDto['type'],
          projectId,
          assigneeId:
            row.assigneeId && row.assigneeId !== ''
              ? Number(row.assigneeId)
              : undefined,
          dueDate: row.dueDate || undefined,
        };
        await this.create(dto);
        result.created++;
      } catch (err) {
        result.failed++;
        const message =
          err instanceof Error ? err.message : String(err);
        result.errors.push({ row: lineNum, message });
      }
    }

    return result;
  }

  private requireField(
    row: Record<string, string>,
    key: string,
    line: number,
  ): string {
    const value = row[key];
    if (value == null || value === '') {
      throw new BadRequestException(`Row ${line}: missing required field "${key}"`);
    }
    return value;
  }

  private async wouldCreateCycle(
    ticketId: number,
    blockerId: number,
  ): Promise<boolean> {
    // BFS from blockerId following its own blockers. If we reach ticketId, adding
    // ticketId -> blockerId would close a cycle.
    const visited = new Set<number>();
    const queue: number[] = [blockerId];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current === ticketId) return true;
      if (visited.has(current)) continue;
      visited.add(current);
      const node = await this.ticketRepo.findOne({
        where: { id: current, deletedAt: IsNull() },
        relations: ['blockedBy'],
        withDeleted: false,
      });
      for (const child of node?.blockedBy ?? []) {
        if (!visited.has(child.id)) queue.push(child.id);
      }
    }
    return false;
  }
}
