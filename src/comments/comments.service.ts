import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityNotFoundError,
  OptimisticLockVersionMismatchError,
  Repository,
} from 'typeorm';
import { TicketsService } from '../tickets/tickets.service';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { Comment } from './comment.entity';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

const MENTION_RE = /@([A-Za-z0-9_]+)/g;

export interface MentionedUserView {
  id: number;
  username: string;
  fullName: string;
}

export interface CommentResponse {
  id: number;
  ticketId: number;
  authorId: number;
  content: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  mentionedUsers: MentionedUserView[];
}

@Injectable()
export class CommentsService {
  constructor(
    @InjectRepository(Comment)
    private readonly commentRepo: Repository<Comment>,
    private readonly ticketsService: TicketsService,
    private readonly usersService: UsersService,
  ) {}

  async findByTicket(ticketId: number): Promise<CommentResponse[]> {
    await this.ticketsService.findOne(ticketId);
    const comments = await this.commentRepo.find({
      where: { ticketId },
      relations: ['mentionedUsers'],
      order: { createdAt: 'ASC' },
    });
    return comments.map((c) => this.toResponse(c));
  }

  async create(
    ticketId: number,
    authorId: number,
    dto: CreateCommentDto,
  ): Promise<CommentResponse> {
    await this.ticketsService.findOne(ticketId);
    const mentions = await this.resolveMentions(dto.content);
    const comment = this.commentRepo.create({
      ticketId,
      authorId,
      content: dto.content,
      mentionedUsers: mentions,
    });
    const saved = await this.commentRepo.save(comment);
    return this.reloadResponse(saved.id);
  }

  async update(
    ticketId: number,
    commentId: number,
    dto: UpdateCommentDto,
  ): Promise<CommentResponse> {
    await this.ticketsService.findOne(ticketId);

    let comment: Comment;
    try {
      comment = await this.commentRepo.findOneOrFail({
        where: { id: commentId, ticketId },
        relations: ['mentionedUsers'],
        lock: { mode: 'optimistic', version: dto.version },
      });
    } catch (err) {
      if (err instanceof OptimisticLockVersionMismatchError) {
        throw new ConflictException(
          `Version conflict on comment ${commentId}: client sent version ${dto.version}, server is ahead`,
        );
      }
      if (err instanceof EntityNotFoundError) {
        throw new NotFoundException(
          `Comment ${commentId} not found on ticket ${ticketId}`,
        );
      }
      throw err;
    }

    comment.content = dto.content;
    comment.mentionedUsers = await this.resolveMentions(dto.content);
    const saved = await this.commentRepo.save(comment);
    return this.reloadResponse(saved.id);
  }

  async remove(ticketId: number, commentId: number): Promise<void> {
    await this.ticketsService.findOne(ticketId);
    // The owning side of comment_mentions is on Comment — TypeORM does not
    // cascade-delete the join rows automatically when we hard-delete by id.
    // Load the entity so .remove() cleans the join table for us.
    const comment = await this.commentRepo.findOne({
      where: { id: commentId, ticketId },
      relations: ['mentionedUsers'],
    });
    if (!comment) {
      throw new NotFoundException(
        `Comment ${commentId} not found on ticket ${ticketId}`,
      );
    }
    comment.mentionedUsers = [];
    await this.commentRepo.save(comment);
    await this.commentRepo.delete({ id: commentId, ticketId });
  }

  async findMentionsForUser(
    userId: number,
    page: number,
    pageSize: number,
  ): Promise<{ data: CommentResponse[]; total: number; page: number }> {
    await this.usersService.findOne(userId);

    // Two-step: first pick the comment ids that mention the user, then load
    // them with the full mention relation so the response is shaped correctly.
    const idRows = await this.commentRepo
      .createQueryBuilder('c')
      .innerJoin('c.mentionedUsers', 'm', 'm.id = :userId', { userId })
      .orderBy('c.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .select('c.id', 'id')
      .getRawMany<{ id: number }>();

    const total = await this.commentRepo
      .createQueryBuilder('c')
      .innerJoin('c.mentionedUsers', 'm', 'm.id = :userId', { userId })
      .getCount();

    if (idRows.length === 0) return { data: [], total, page };

    const ids = idRows.map((r) => r.id);
    const comments = await this.commentRepo.find({
      where: ids.map((id) => ({ id })),
      relations: ['mentionedUsers'],
    });
    // Preserve the DESC-by-createdAt order from the windowed query.
    const byId = new Map(comments.map((c) => [c.id, c]));
    const ordered = ids.map((id) => byId.get(id)!).filter(Boolean);
    return {
      data: ordered.map((c) => this.toResponse(c)),
      total,
      page,
    };
  }

  private async resolveMentions(content: string): Promise<User[]> {
    const matches = Array.from(content.matchAll(MENTION_RE));
    if (matches.length === 0) return [];
    const unique = Array.from(new Set(matches.map((m) => m[1])));
    // Unknown usernames are silently dropped — mentioning a non-existent user
    // is not a validation error, just a no-op (spec says mentions are "validated
    // and persisted", which we read as: persist only the resolvable ones).
    return this.usersService.findByUsernames(unique);
  }

  private async reloadResponse(id: number): Promise<CommentResponse> {
    const reloaded = await this.commentRepo.findOne({
      where: { id },
      relations: ['mentionedUsers'],
    });
    if (!reloaded) {
      throw new NotFoundException(`Comment ${id} not found after save`);
    }
    return this.toResponse(reloaded);
  }

  private toResponse(c: Comment): CommentResponse {
    return {
      id: c.id,
      ticketId: c.ticketId,
      authorId: c.authorId,
      content: c.content,
      version: c.version,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      mentionedUsers: (c.mentionedUsers ?? []).map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
      })),
    };
  }
}
