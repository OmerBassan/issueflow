import { TicketStatus } from './enums/ticket-status.enum';
import { isValidForwardTransition, nextStatus } from './ticket-status.machine';

describe('ticket-status.machine', () => {
  describe('nextStatus', () => {
    it('TODO -> IN_PROGRESS', () => {
      expect(nextStatus(TicketStatus.TODO)).toBe(TicketStatus.IN_PROGRESS);
    });

    it('IN_PROGRESS -> IN_REVIEW', () => {
      expect(nextStatus(TicketStatus.IN_PROGRESS)).toBe(TicketStatus.IN_REVIEW);
    });

    it('IN_REVIEW -> DONE', () => {
      expect(nextStatus(TicketStatus.IN_REVIEW)).toBe(TicketStatus.DONE);
    });

    it('DONE is terminal (next is null)', () => {
      expect(nextStatus(TicketStatus.DONE)).toBeNull();
    });
  });

  describe('isValidForwardTransition', () => {
    it('treats no-op same-status transitions as valid', () => {
      for (const s of Object.values(TicketStatus)) {
        expect(isValidForwardTransition(s, s)).toBe(true);
      }
    });

    it('accepts each adjacent forward step', () => {
      expect(
        isValidForwardTransition(TicketStatus.TODO, TicketStatus.IN_PROGRESS),
      ).toBe(true);
      expect(
        isValidForwardTransition(
          TicketStatus.IN_PROGRESS,
          TicketStatus.IN_REVIEW,
        ),
      ).toBe(true);
      expect(
        isValidForwardTransition(TicketStatus.IN_REVIEW, TicketStatus.DONE),
      ).toBe(true);
    });

    it('rejects skip-forward (TODO -> IN_REVIEW)', () => {
      expect(
        isValidForwardTransition(TicketStatus.TODO, TicketStatus.IN_REVIEW),
      ).toBe(false);
    });

    it('rejects skip-forward (TODO -> DONE)', () => {
      expect(
        isValidForwardTransition(TicketStatus.TODO, TicketStatus.DONE),
      ).toBe(false);
    });

    it('rejects skip-forward (IN_PROGRESS -> DONE)', () => {
      expect(
        isValidForwardTransition(TicketStatus.IN_PROGRESS, TicketStatus.DONE),
      ).toBe(false);
    });

    it('rejects backward (IN_PROGRESS -> TODO)', () => {
      expect(
        isValidForwardTransition(TicketStatus.IN_PROGRESS, TicketStatus.TODO),
      ).toBe(false);
    });

    it('rejects backward (IN_REVIEW -> IN_PROGRESS)', () => {
      expect(
        isValidForwardTransition(
          TicketStatus.IN_REVIEW,
          TicketStatus.IN_PROGRESS,
        ),
      ).toBe(false);
    });

    it('rejects backward (DONE -> IN_REVIEW)', () => {
      expect(
        isValidForwardTransition(TicketStatus.DONE, TicketStatus.IN_REVIEW),
      ).toBe(false);
    });

    it('rejects every backward and skip-forward pair (exhaustive matrix)', () => {
      const order = [
        TicketStatus.TODO,
        TicketStatus.IN_PROGRESS,
        TicketStatus.IN_REVIEW,
        TicketStatus.DONE,
      ];
      for (let i = 0; i < order.length; i++) {
        for (let j = 0; j < order.length; j++) {
          const expected = i === j || j === i + 1;
          expect(isValidForwardTransition(order[i], order[j])).toBe(expected);
        }
      }
    });
  });
});
