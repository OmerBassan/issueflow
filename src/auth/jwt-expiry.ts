import { ConfigService } from '@nestjs/config';

export function getJwtExpiresInSeconds(config: ConfigService): number {
  const raw = config.get<string>('JWT_EXPIRES_IN', '3600');
  const parsed = parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0 || String(parsed) !== raw.trim()) {
    throw new Error(
      `Invalid JWT_EXPIRES_IN="${raw}". Expected a positive integer (seconds), e.g. 3600.`,
    );
  }
  return parsed;
}
