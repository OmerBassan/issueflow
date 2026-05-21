import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

describe('AuthService — JWT blacklist', () => {
  let service: AuthService;
  let jwtService: { decode: jest.Mock; sign: jest.Mock };

  beforeEach(async () => {
    jwtService = {
      decode: jest.fn(),
      sign: jest.fn().mockReturnValue('signed.jwt.token'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: {} },
        { provide: JwtService, useValue: jwtService },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('3600') },
        },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  it('a token reported by logout() is then blacklisted', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    jwtService.decode.mockReturnValue({ exp });
    service.logout('tok-A');
    expect(service.isBlacklisted('tok-A')).toBe(true);
  });

  it('a fresh, never-revoked token is NOT blacklisted', () => {
    expect(service.isBlacklisted('tok-fresh')).toBe(false);
  });

  it('evicts an expired entry on isBlacklisted() read (no memory leak)', () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    jwtService.decode.mockReturnValue({ exp: past });
    service.logout('tok-expired');
    // The entry IS in the map at this point, but read-time eviction
    // should both return false AND clean it up.
    expect(service.isBlacklisted('tok-expired')).toBe(false);
    // Second read confirms it was actually removed (no flapping).
    expect(service.isBlacklisted('tok-expired')).toBe(false);
  });

  it('ignores undecodable tokens (decode returns null)', () => {
    jwtService.decode.mockReturnValue(null);
    service.logout('garbage');
    expect(service.isBlacklisted('garbage')).toBe(false);
  });

  it('ignores tokens with no exp claim', () => {
    jwtService.decode.mockReturnValue({ sub: 1 });
    service.logout('no-exp');
    expect(service.isBlacklisted('no-exp')).toBe(false);
  });

  it('ignores an empty token (no decode attempt)', () => {
    service.logout('');
    expect(jwtService.decode).not.toHaveBeenCalled();
  });

  it('login() returns the expected token envelope', () => {
    const out = service.login({
      id: 1,
      username: 'jdoe',
      email: 'j@d.co',
      fullName: 'J Doe',
      role: 'DEVELOPER' as any,
    });
    expect(out).toEqual({
      accessToken: 'signed.jwt.token',
      tokenType: 'Bearer',
      expiresIn: 3600,
    });
    expect(jwtService.sign).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: 1,
        username: 'jdoe',
        email: 'j@d.co',
        fullName: 'J Doe',
        role: 'DEVELOPER',
      }),
    );
  });
});
