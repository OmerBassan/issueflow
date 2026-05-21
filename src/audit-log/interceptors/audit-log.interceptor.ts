import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, concatMap, from, map, of } from 'rxjs';
import { AuditLogService } from '../audit-log.service';
import { AUDIT_META, AuditMeta } from '../decorators/auditable.decorator';
import { AuditAction } from '../enums/audit-action.enum';
import { AuditActor } from '../enums/audit-actor.enum';

const ID_PARAM_KEYS = [
  'ticketId',
  'commentId',
  'projectId',
  'userId',
  'blockerId',
  'id',
];

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditLogInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly auditLogService: AuditLogService,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.get<AuditMeta>(AUDIT_META, ctx.getHandler());
    if (!meta) return next.handle();

    const req = ctx
      .switchToHttp()
      .getRequest<{
        method: string;
        params: Record<string, string>;
        user?: { id: number };
      }>();

    const action = meta.action ?? this.inferAction(req.method);
    if (!action) return next.handle();

    // concatMap (not tap) so we await the audit INSERT before the response is
    // released to the client. Otherwise immediate follow-up GETs would race the
    // write — see the original F2 DELETE race.
    return next.handle().pipe(
      concatMap((body) => {
        const entityId = this.resolveEntityId(req.params, body);
        if (entityId == null) return of(body);

        const writeAudit = this.auditLogService
          .log({
            action,
            entityType: meta.entityType,
            entityId,
            performedBy: req.user?.id ?? null,
            actor: AuditActor.USER,
          })
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            this.logger.warn(`audit write failed: ${msg}`);
          });

        return from(writeAudit).pipe(map(() => body));
      }),
    );
  }

  private inferAction(method: string): AuditAction | null {
    switch (method.toUpperCase()) {
      case 'POST':
        return AuditAction.CREATE;
      case 'PATCH':
      case 'PUT':
        return AuditAction.UPDATE;
      case 'DELETE':
        return AuditAction.DELETE;
      default:
        return null;
    }
  }

  private resolveEntityId(
    params: Record<string, string>,
    body: unknown,
  ): number | null {
    for (const key of ID_PARAM_KEYS) {
      const raw = params?.[key];
      if (raw != null) {
        const parsed = parseInt(raw, 10);
        if (Number.isFinite(parsed)) return parsed;
      }
    }
    if (body && typeof body === 'object' && 'id' in body) {
      const bodyId = (body as { id?: unknown }).id;
      if (typeof bodyId === 'number' && Number.isFinite(bodyId)) return bodyId;
    }
    return null;
  }
}
