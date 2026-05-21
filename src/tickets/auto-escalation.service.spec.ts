import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditAction } from '../audit-log/enums/audit-action.enum';
import { AuditActor } from '../audit-log/enums/audit-actor.enum';
import { AutoEscalationService } from './auto-escalation.service';
import { TicketPriority } from './enums/ticket-priority.enum';
import { TicketStatus } from './enums/ticket-status.enum';
import { TicketType } from './enums/ticket-type.enum';
import { Ticket } from './ticket.entity';

function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 1,
    title: 't',
    description: 'd',
    status: TicketStatus.IN_PROGRESS,
    priority: TicketPriority.LOW,
    type: TicketType.FEATURE,
    projectId: 100,
    assigneeId: null,
    dueDate: new Date('2020-01-01'),
    isOverdue: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    version: 1,
    blockedBy: [],
    ...overrides,
  } as Ticket;
}

describe('AutoEscalationService', () => {
  let service: AutoEscalationService;
  let ticketRepo: { find: jest.Mock; save: jest.Mock };
  let auditLogService: { log: jest.Mock };

  beforeEach(async () => {
    ticketRepo = {
      find: jest.fn(),
      save: jest.fn().mockImplementation((t) => Promise.resolve(t)),
    };
    auditLogService = { log: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AutoEscalationService,
        { provide: getRepositoryToken(Ticket), useValue: ticketRepo },
        { provide: AuditLogService, useValue: auditLogService },
      ],
    }).compile();

    service = module.get(AutoEscalationService);
  });

  it('promotes LOW -> MEDIUM on overdue and writes AUTO_ESCALATE', async () => {
    const t = makeTicket({ priority: TicketPriority.LOW });
    ticketRepo.find.mockResolvedValue([t]);

    await service.run();

    expect(t.priority).toBe(TicketPriority.MEDIUM);
    expect(t.isOverdue).toBe(true);
    expect(auditLogService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.AUTO_ESCALATE,
        actor: AuditActor.SYSTEM,
        performedBy: null,
        entityId: t.id,
      }),
    );
  });

  it('promotes MEDIUM -> HIGH on overdue', async () => {
    const t = makeTicket({ priority: TicketPriority.MEDIUM });
    ticketRepo.find.mockResolvedValue([t]);
    await service.run();
    expect(t.priority).toBe(TicketPriority.HIGH);
    expect(t.isOverdue).toBe(true);
  });

  it('promotes HIGH -> CRITICAL on overdue', async () => {
    const t = makeTicket({ priority: TicketPriority.HIGH });
    ticketRepo.find.mockResolvedValue([t]);
    await service.run();
    expect(t.priority).toBe(TicketPriority.CRITICAL);
    expect(t.isOverdue).toBe(true);
  });

  it('is fully idempotent when ticket is already CRITICAL + isOverdue', async () => {
    const t = makeTicket({
      priority: TicketPriority.CRITICAL,
      isOverdue: true,
    });
    ticketRepo.find.mockResolvedValue([t]);

    await service.run();

    // CRITICAL + already overdue → skipped before save
    expect(ticketRepo.save).not.toHaveBeenCalled();
    expect(auditLogService.log).not.toHaveBeenCalled();
    expect(t.priority).toBe(TicketPriority.CRITICAL);
  });

  it('flags CRITICAL + !isOverdue as overdue but writes NO audit row (no escalation)', async () => {
    const t = makeTicket({
      priority: TicketPriority.CRITICAL,
      isOverdue: false,
    });
    ticketRepo.find.mockResolvedValue([t]);

    await service.run();

    expect(t.isOverdue).toBe(true);
    expect(t.priority).toBe(TicketPriority.CRITICAL);
    expect(ticketRepo.save).toHaveBeenCalledTimes(1);
    expect(auditLogService.log).not.toHaveBeenCalled();
  });

  it('does not write an audit row when save() fails', async () => {
    const t = makeTicket({ priority: TicketPriority.LOW });
    ticketRepo.find.mockResolvedValue([t]);
    ticketRepo.save.mockRejectedValueOnce(new Error('db down'));

    await service.run();

    expect(auditLogService.log).not.toHaveBeenCalled();
  });

  it('processes every overdue ticket in one tick', async () => {
    const tickets = [
      makeTicket({ id: 1, priority: TicketPriority.LOW }),
      makeTicket({ id: 2, priority: TicketPriority.MEDIUM }),
      makeTicket({ id: 3, priority: TicketPriority.HIGH }),
    ];
    ticketRepo.find.mockResolvedValue(tickets);

    await service.run();

    expect(tickets[0].priority).toBe(TicketPriority.MEDIUM);
    expect(tickets[1].priority).toBe(TicketPriority.HIGH);
    expect(tickets[2].priority).toBe(TicketPriority.CRITICAL);
    expect(auditLogService.log).toHaveBeenCalledTimes(3);
  });
});
