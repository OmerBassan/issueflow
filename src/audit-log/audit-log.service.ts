import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './audit-log.entity';
import { AuditLogQueryDto } from './dto/audit-log-query.dto';
import { AuditAction } from './enums/audit-action.enum';
import { AuditActor } from './enums/audit-actor.enum';
import { AuditEntityType } from './enums/audit-entity-type.enum';

export interface LogInput {
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: number;
  performedBy: number | null;
  actor: AuditActor;
}

@Injectable()
export class AuditLogService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
  ) {}

  async log(input: LogInput): Promise<void> {
    const row = this.auditRepo.create(input);
    await this.auditRepo.save(row);
  }

  find(filter: AuditLogQueryDto): Promise<AuditLog[]> {
    const where: Partial<AuditLog> = {};
    if (filter.entityType) where.entityType = filter.entityType;
    if (filter.entityId != null) where.entityId = filter.entityId;
    if (filter.action) where.action = filter.action;
    if (filter.actor) where.actor = filter.actor;
    return this.auditRepo.find({
      where,
      order: { timestamp: 'DESC' },
    });
  }
}
