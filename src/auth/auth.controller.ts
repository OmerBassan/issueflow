import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Request,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @HttpCode(200)
  @Post('login')
  async login(@Body() dto: LoginDto) {
    const user = await this.authService.validateUser(dto.username, dto.password);
    return this.authService.login(user);
  }

  @HttpCode(200)
  @Post('logout')
  logout(@Request() req: { headers: { authorization?: string } }) {
    const token = req.headers.authorization?.slice(7) ?? '';
    this.authService.logout(token);
    return {};
  }

  @Get('me')
  me(@CurrentUser() user: unknown) {
    return user;
  }
}
