import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional } from 'class-validator';
import { AuditAction } from '../enums/audit-action.enum';
import { AuditActor } from '../enums/audit-actor.enum';
import { AuditEntityType } from '../enums/audit-entity-type.enum';

export class AuditLogQueryDto {
  @IsOptional()
  @IsEnum(AuditEntityType)
  entityType?: AuditEntityType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  entityId?: number;

  @IsOptional()
  @IsEnum(AuditAction)
  action?: AuditAction;

  @IsOptional()
  @IsEnum(AuditActor)
  actor?: AuditActor;
}
