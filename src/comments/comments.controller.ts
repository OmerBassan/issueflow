import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Auditable } from '../audit-log/decorators/auditable.decorator';
import { AuditEntityType } from '../audit-log/enums/audit-entity-type.enum';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

@Controller('tickets/:ticketId/comments')
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Get()
  findAll(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.commentsService.findByTicket(ticketId);
  }

  @HttpCode(200)
  @Post()
  @Auditable({ entityType: AuditEntityType.COMMENT })
  create(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @CurrentUser() user: { id: number },
    @Body() dto: CreateCommentDto,
  ) {
    return this.commentsService.create(ticketId, user.id, dto);
  }

  @HttpCode(200)
  @Patch(':commentId')
  @Auditable({ entityType: AuditEntityType.COMMENT })
  update(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @Body() dto: UpdateCommentDto,
  ) {
    return this.commentsService.update(ticketId, commentId, dto);
  }

  @HttpCode(200)
  @Delete(':commentId')
  @Auditable({ entityType: AuditEntityType.COMMENT })
  remove(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('commentId', ParseIntPipe) commentId: number,
  ) {
    return this.commentsService.remove(ticketId, commentId);
  }
}
