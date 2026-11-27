import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';
import { UserRole } from '@talento/shared';

export interface JwtPayload {
  userId: string;
  email: string;
  role: UserRole;
  organizationId?: string | null;
}

export function signAccessToken(payload: JwtPayload): string {
  return jwt.sign(payload, ENV.JWT_SECRET, {
    expiresIn: '1h',
  });
}

export function signRefreshToken(payload: JwtPayload): string {
  return jwt.sign(payload, ENV.JWT_REFRESH_SECRET, {
    expiresIn: '7d',
  });
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, ENV.JWT_SECRET) as JwtPayload;
}

export function verifyRefreshToken(token: string): JwtPayload {
  return jwt.verify(token, ENV.JWT_REFRESH_SECRET) as JwtPayload;
}
