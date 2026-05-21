import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AuditAction } from './enums/audit-action.enum';
import { AuditActor } from './enums/audit-actor.enum';
import { AuditEntityType } from './enums/audit-entity-type.enum';

@Entity('audit_logs')
@Index('idx_audit_entity_time', ['entityType', 'entityId', 'timestamp'])
export class AuditLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'enum', enum: AuditAction })
  action: AuditAction;

  @Column({ type: 'enum', enum: AuditEntityType })
  entityType: AuditEntityType;

  @Column()
  entityId: number;

  @Column({ type: 'int', nullable: true })
  performedBy: number | null;

  @Column({ type: 'enum', enum: AuditActor })
  actor: AuditActor;

  @CreateDateColumn()
  timestamp: Date;
}
