import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  EntityNotFoundError,
  OptimisticLockVersionMismatchError,
} from 'typeorm';
import { AuditLogService } from '../audit-log/audit-log.service';
import { ProjectsService } from '../projects/projects.service';
import { UsersService } from '../users/users.service';
import { TicketPriority } from './enums/ticket-priority.enum';
import { TicketStatus } from './enums/ticket-status.enum';
import { TicketType } from './enums/ticket-type.enum';
import { Ticket } from './ticket.entity';
import { TicketsService } from './tickets.service';

type RepoMock = {
  findOneBy: jest.Mock;
  findOne: jest.Mock;
  findOneOrFail: jest.Mock;
  save: jest.Mock;
  find: jest.Mock;
  softDelete: jest.Mock;
  restore: jest.Mock;
  delete: jest.Mock;
  createQueryBuilder: jest.Mock;
  manager: { createQueryBuilder: jest.Mock };
};

function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 1,
    title: 't',
    description: 'd',
    status: TicketStatus.TODO,
    priority: TicketPriority.MEDIUM,
    type: TicketType.FEATURE,
    projectId: 100,
    assigneeId: null,
    dueDate: null,
    isOverdue: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    version: 1,
    blockedBy: [],
    ...overrides,
  } as Ticket;
}

describe('TicketsService', () => {
  let service: TicketsService;
  let ticketRepo: RepoMock;
  let auditLogService: { log: jest.Mock };

  beforeEach(async () => {
    ticketRepo = {
      findOneBy: jest.fn(),
      findOne: jest.fn(),
      findOneOrFail: jest.fn(),
      save: jest.fn().mockImplementation((t) => Promise.resolve(t)),
      find: jest.fn(),
      softDelete: jest.fn().mockResolvedValue(undefined),
      restore: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(),
      manager: { createQueryBuilder: jest.fn() },
    };
    auditLogService = { log: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TicketsService,
        { provide: getRepositoryToken(Ticket), useValue: ticketRepo },
        {
          provide: ProjectsService,
          useValue: { findOne: jest.fn().mockResolvedValue({ id: 100 }) },
        },
        {
          provide: UsersService,
          useValue: { findOne: jest.fn().mockResolvedValue({ id: 1 }) },
        },
        { provide: AuditLogService, useValue: auditLogService },
      ],
    }).compile();

    service = module.get(TicketsService);
  });

  // ─── State machine progression boundaries ────────────────────────────────
  describe('update — state machine boundaries', () => {
    it('allows forward transition TODO -> IN_PROGRESS', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ status: TicketStatus.TODO }),
      );
      const result = await service.update(1, {
        version: 1,
        status: TicketStatus.IN_PROGRESS,
      } as any);
      expect(result.status).toBe(TicketStatus.IN_PROGRESS);
      expect(ticketRepo.save).toHaveBeenCalledTimes(1);
    });

    it('allows forward transition IN_PROGRESS -> IN_REVIEW', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ status: TicketStatus.IN_PROGRESS }),
      );
      const result = await service.update(1, {
        version: 1,
        status: TicketStatus.IN_REVIEW,
      } as any);
      expect(result.status).toBe(TicketStatus.IN_REVIEW);
    });

    it('rejects skip-forward TODO -> IN_REVIEW with 400', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ status: TicketStatus.TODO }),
      );
      await expect(
        service.update(1, {
          version: 1,
          status: TicketStatus.IN_REVIEW,
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(ticketRepo.save).not.toHaveBeenCalled();
    });

    it('rejects skip-forward TODO -> DONE with 400', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ status: TicketStatus.TODO }),
      );
      await expect(
        service.update(1, {
          version: 1,
          status: TicketStatus.DONE,
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects backward IN_PROGRESS -> TODO with 400', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ status: TicketStatus.IN_PROGRESS }),
      );
      await expect(
        service.update(1, {
          version: 1,
          status: TicketStatus.TODO,
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects backward IN_REVIEW -> IN_PROGRESS with 400', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ status: TicketStatus.IN_REVIEW }),
      );
      await expect(
        service.update(1, {
          version: 1,
          status: TicketStatus.IN_PROGRESS,
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects ANY update on a DONE ticket (immutability)', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ status: TicketStatus.DONE }),
      );
      await expect(
        service.update(1, { version: 1, title: 'new' } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  // ─── Concurrency / optimistic locking ─────────────────────────────────────
  describe('update — concurrency exceptions', () => {
    it('maps OptimisticLockVersionMismatchError -> 409 Conflict', async () => {
      ticketRepo.findOneOrFail.mockRejectedValue(
        new OptimisticLockVersionMismatchError('Ticket', 2, 1),
      );
      await expect(
        service.update(1, { version: 1, title: 'x' } as any),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('maps EntityNotFoundError -> 404 NotFound', async () => {
      ticketRepo.findOneOrFail.mockRejectedValue(
        new EntityNotFoundError(Ticket, { id: 99 }),
      );
      await expect(
        service.update(99, { version: 1, title: 'x' } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('passes dto.version into the optimistic lock', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ status: TicketStatus.TODO }),
      );
      await service.update(1, { version: 7, title: 'x' } as any);
      expect(ticketRepo.findOneOrFail).toHaveBeenCalledWith(
        expect.objectContaining({
          lock: { mode: 'optimistic', version: 7 },
        }),
      );
    });

    it('clears isOverdue when priority is manually patched', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({
          status: TicketStatus.IN_PROGRESS,
          priority: TicketPriority.CRITICAL,
          isOverdue: true,
        }),
      );
      const result = await service.update(1, {
        version: 1,
        priority: TicketPriority.MEDIUM,
      } as any);
      expect(result.isOverdue).toBe(false);
      expect(result.priority).toBe(TicketPriority.MEDIUM);
    });

    it('leaves isOverdue alone when priority is NOT in the DTO', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({
          status: TicketStatus.IN_PROGRESS,
          isOverdue: true,
        }),
      );
      const result = await service.update(1, {
        version: 1,
        title: 'rename',
      } as any);
      expect(result.isOverdue).toBe(true);
    });
  });

  // ─── Dependency blocking rules ────────────────────────────────────────────
  describe('addDependency — blocking rules', () => {
    it('rejects self-block with 400', async () => {
      await expect(service.addDependency(1, 1)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(ticketRepo.findOneBy).not.toHaveBeenCalled();
    });

    it('rejects cross-project block with 400', async () => {
      ticketRepo.findOneBy
        .mockResolvedValueOnce(makeTicket({ id: 1, projectId: 100 }))
        .mockResolvedValueOnce(makeTicket({ id: 2, projectId: 200 }));
      await expect(service.addDependency(1, 2)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rejects duplicate dependency with 409', async () => {
      ticketRepo.findOneBy
        .mockResolvedValueOnce(makeTicket({ id: 1, projectId: 100 }))
        .mockResolvedValueOnce(makeTicket({ id: 2, projectId: 100 }));
      // dependencyExists() sees ticket 1 already blocked by 2
      ticketRepo.findOne.mockResolvedValueOnce(
        makeTicket({ id: 1, blockedBy: [makeTicket({ id: 2 })] }),
      );
      await expect(service.addDependency(1, 2)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('rejects a dependency that would close a cycle with 400', async () => {
      // 2 already blocks 1 transitively. Adding 1 -> 2 closes the loop.
      ticketRepo.findOneBy
        .mockResolvedValueOnce(makeTicket({ id: 1, projectId: 100 }))
        .mockResolvedValueOnce(makeTicket({ id: 2, projectId: 100 }));
      // dependencyExists: no existing 1 -> 2
      ticketRepo.findOne.mockResolvedValueOnce(
        makeTicket({ id: 1, blockedBy: [] }),
      );
      // BFS from 2 reaches 1 because 2 is blocked by 1
      ticketRepo.findOne.mockResolvedValueOnce(
        makeTicket({ id: 2, blockedBy: [makeTicket({ id: 1 })] }),
      );
      await expect(service.addDependency(1, 2)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rejects when the ticket does not exist with 404', async () => {
      ticketRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.addDependency(1, 2)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('update — DONE transition gated by blockers', () => {
    it('rejects IN_REVIEW -> DONE when any blocker is not DONE', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ id: 1, status: TicketStatus.IN_REVIEW }),
      );
      ticketRepo.findOne.mockResolvedValue(
        makeTicket({
          id: 1,
          blockedBy: [makeTicket({ id: 2, status: TicketStatus.IN_PROGRESS })],
        }),
      );
      await expect(
        service.update(1, {
          version: 1,
          status: TicketStatus.DONE,
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(ticketRepo.save).not.toHaveBeenCalled();
    });

    it('allows IN_REVIEW -> DONE when all blockers are DONE', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ id: 1, status: TicketStatus.IN_REVIEW }),
      );
      ticketRepo.findOne.mockResolvedValue(
        makeTicket({
          id: 1,
          blockedBy: [makeTicket({ id: 2, status: TicketStatus.DONE })],
        }),
      );
      const result = await service.update(1, {
        version: 1,
        status: TicketStatus.DONE,
      } as any);
      expect(result.status).toBe(TicketStatus.DONE);
    });

    it('allows IN_REVIEW -> DONE when there are no blockers', async () => {
      ticketRepo.findOneOrFail.mockResolvedValue(
        makeTicket({ id: 1, status: TicketStatus.IN_REVIEW }),
      );
      ticketRepo.findOne.mockResolvedValue(
        makeTicket({ id: 1, blockedBy: [] }),
      );
      const result = await service.update(1, {
        version: 1,
        status: TicketStatus.DONE,
      } as any);
      expect(result.status).toBe(TicketStatus.DONE);
    });
  });
});
