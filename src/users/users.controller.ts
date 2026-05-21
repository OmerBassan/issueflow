import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { Auditable } from '../audit-log/decorators/auditable.decorator';
import { AuditAction } from '../audit-log/enums/audit-action.enum';
import { AuditEntityType } from '../audit-log/enums/audit-entity-type.enum';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  findAll() {
    return this.usersService.findAll();
  }

  @Get(':userId')
  findOne(@Param('userId', ParseIntPipe) userId: number) {
    return this.usersService.findOne(userId);
  }

  @HttpCode(200)
  @Post()
  @Roles(Role.ADMIN)
  @Auditable({ entityType: AuditEntityType.USER })
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  @HttpCode(200)
  @Post('update/:userId')
  @Roles(Role.ADMIN)
  @Auditable({ entityType: AuditEntityType.USER, action: AuditAction.UPDATE })
  update(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.update(userId, dto);
  }

  @HttpCode(200)
  @Delete(':userId')
  @Roles(Role.ADMIN)
  @Auditable({ entityType: AuditEntityType.USER, action: AuditAction.DELETE })
  remove(@Param('userId', ParseIntPipe) userId: number) {
    return this.usersService.remove(userId);
  }
}
