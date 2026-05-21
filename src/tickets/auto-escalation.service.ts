import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThan, Not, Repository } from 'typeorm';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditAction } from '../audit-log/enums/audit-action.enum';
import { AuditActor } from '../audit-log/enums/audit-actor.enum';
import { AuditEntityType } from '../audit-log/enums/audit-entity-type.enum';
import { TicketPriority } from './enums/ticket-priority.enum';
import { TicketStatus } from './enums/ticket-status.enum';
import { Ticket } from './ticket.entity';

const ESCALATION: Record<TicketPriority, TicketPriority | null> = {
  [TicketPriority.LOW]: TicketPriority.MEDIUM,
  [TicketPriority.MEDIUM]: TicketPriority.HIGH,
  [TicketPriority.HIGH]: TicketPriority.CRITICAL,
  [TicketPriority.CRITICAL]: null,
};

@Injectable()
export class AutoEscalationService {
  private readonly logger = new Logger(AutoEscalationService.name);

  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepo: Repository<Ticket>,
    private readonly auditLogService: AuditLogService,
  ) {}

  // Runs every minute. The job is idempotent: once a ticket's `isOverdue` is
  // true and priority is CRITICAL (or it's DONE), subsequent runs do nothing.
  // Each priority bump happens at most once per cron tick.
  @Cron(CronExpression.EVERY_MINUTE)
  async run(): Promise<void> {
    const now = new Date();
    const candidates = await this.ticketRepo.find({
      where: {
        dueDate: LessThan(now),
        status: Not(TicketStatus.DONE),
        deletedAt: IsNull(),
      },
    });

    for (const ticket of candidates) {
      const wasOverdue = ticket.isOverdue;
      const nextPriority = ESCALATION[ticket.priority];

      // Nothing to do — already at CRITICAL and already flagged overdue.
      if (wasOverdue && nextPriority === null) continue;

      const oldPriority = ticket.priority;
      ticket.isOverdue = true;
      if (nextPriority !== null) ticket.priority = nextPriority;

      try {
        await this.ticketRepo.save(ticket);
        if (nextPriority !== null) {
          await this.auditLogService.log({
            action: AuditAction.AUTO_ESCALATE,
            entityType: AuditEntityType.TICKET,
            entityId: ticket.id,
            performedBy: null,
            actor: AuditActor.SYSTEM,
          });
          this.logger.log(
            `Ticket ${ticket.id} escalated ${oldPriority} -> ${nextPriority}`,
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`escalation failed for ticket ${ticket.id}: ${msg}`);
      }
    }
  }
}
