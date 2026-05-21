import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcryptjs from 'bcryptjs';
import { Role } from '../common/enums/role.enum';
import { UsersService } from '../users/users.service';
import { getJwtExpiresInSeconds } from './jwt-expiry';

@Injectable()
export class AuthService {
  // token -> unix-seconds expiry. Entries are evicted lazily on read and on insert.
  // In a multi-replica deployment this MUST be replaced with Redis (or similar)
  // so revocations propagate across nodes.
  private readonly blacklist = new Map<string, number>();

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async validateUser(username: string, password: string) {
    const user = await this.usersService.findByUsername(username);
    if (!user) throw new UnauthorizedException('Invalid credentials');
    const valid = await bcryptjs.compare(password, user.password);
    if (!valid) throw new UnauthorizedException('Invalid credentials');
    return user;
  }

  login(user: {
    id: number;
    username: string;
    email: string;
    fullName: string;
    role: Role;
  }) {
    const payload = {
      sub: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    };
    const accessToken = this.jwtService.sign(payload);
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: getJwtExpiresInSeconds(this.config),
    };
  }

  logout(token: string): void {
    if (!token) return;
    const exp = this.extractExp(token);
    if (exp == null) return;
    this.evictExpired();
    this.blacklist.set(token, exp);
  }

  isBlacklisted(token: string): boolean {
    const exp = this.blacklist.get(token);
    if (exp == null) return false;
    if (exp * 1000 <= Date.now()) {
      this.blacklist.delete(token);
      return false;
    }
    return true;
  }

  private extractExp(token: string): number | null {
    try {
      const decoded = this.jwtService.decode(token) as { exp?: number } | null;
      return typeof decoded?.exp === 'number' ? decoded.exp : null;
    } catch {
      return null;
    }
  }

  private evictExpired(): void {
    const now = Date.now();
    for (const [token, exp] of this.blacklist) {
      if (exp * 1000 <= now) this.blacklist.delete(token);
    }
  }
}
