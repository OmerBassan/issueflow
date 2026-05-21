import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { CommentsService } from './comments.service';
import { MentionsQueryDto } from './dto/mentions-query.dto';

// Route lives under /users/:userId/mentions per the spec, but the data is
// owned by CommentsModule — so the controller belongs here, not in UsersModule.
@Controller('users/:userId/mentions')
export class MentionsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Get()
  findForUser(
    @Param('userId', ParseIntPipe) userId: number,
    @Query() query: MentionsQueryDto,
  ) {
    return this.commentsService.findMentionsForUser(
      userId,
      query.page,
      query.pageSize,
    );
  }
}
