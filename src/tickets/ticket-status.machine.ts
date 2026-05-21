import { TicketStatus } from './enums/ticket-status.enum';

const FORWARD: Record<TicketStatus, TicketStatus | null> = {
  [TicketStatus.TODO]: TicketStatus.IN_PROGRESS,
  [TicketStatus.IN_PROGRESS]: TicketStatus.IN_REVIEW,
  [TicketStatus.IN_REVIEW]: TicketStatus.DONE,
  [TicketStatus.DONE]: null,
};

export function nextStatus(current: TicketStatus): TicketStatus | null {
  return FORWARD[current];
}

export function isValidForwardTransition(
  from: TicketStatus,
  to: TicketStatus,
): boolean {
  if (from === to) return true;
  return FORWARD[from] === to;
}
