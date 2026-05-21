import { SetMetadata } from '@nestjs/common';
import { AuditAction } from '../enums/audit-action.enum';
import { AuditEntityType } from '../enums/audit-entity-type.enum';

export const AUDIT_META = 'audit:meta';

export interface AuditMeta {
  entityType: AuditEntityType;
  action?: AuditAction;
}

export const Auditable = (meta: AuditMeta) => SetMetadata(AUDIT_META, meta);
