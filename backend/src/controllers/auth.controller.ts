import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { hashPassword, comparePassword } from '../utils/hash';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { sendSuccess, sendError } from '../utils/response';
import { UserRole } from '@talento/shared';

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  organizationName: z.string().min(1, 'Organization name is required'),
  role: z.nativeEnum(UserRole).optional().default(UserRole.RECRUITER),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1, 'Password is required'),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export async function register(req: Request, res: Response): Promise<void> {
  const parseResult = registerSchema.safeParse(req.body);
  if (!parseResult.success) {
    const firstErrorMessage = parseResult.error.errors[0]?.message || 'Validation failed';
    sendError(res, firstErrorMessage, 422, parseResult.error.format());
    return;
  }

  const { email, password, firstName, lastName, organizationName, role } = parseResult.data;

  // Check existing user in PostgreSQL
  const existingUser = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
  });

  if (existingUser) {
    sendError(res, 'A user with this email address already exists.', 409);
    return;
  }

  // Create or retrieve organization in PostgreSQL
  const slug = organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const org = await prisma.organization.upsert({
    where: { slug },
    update: {},
    create: {
      name: organizationName,
      slug,
    },
  });

  // Hash password
  const passwordHash = await hashPassword(password);

  // Create user in PostgreSQL
  const newUser = await prisma.user.create({
    data: {
      email: email.toLowerCase(),
      passwordHash,
      firstName,
      lastName,
      role,
      organizationId: org.id,
      isActive: true,
    },
  });

  // If recruiter role, create recruiter record in PostgreSQL
  if (role === UserRole.RECRUITER) {
    await prisma.recruiter.create({
      data: {
        userId: newUser.id,
        organizationId: org.id,
        department: 'Recruiting',
        title: 'Talent Acquisition Partner',
      },
    });
  }

  // Write audit log to PostgreSQL
  await prisma.auditLog.create({
    data: {
      organizationId: org.id,
      userId: newUser.id,
      action: 'USER_REGISTERED',
      resourceType: 'User',
      resourceId: newUser.id,
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
    },
  });

  const jwtPayload = {
    userId: newUser.id,
    email: newUser.email,
    role: newUser.role as UserRole,
    organizationId: org.id,
  };

  const accessToken = signAccessToken(jwtPayload);
  const refreshToken = signRefreshToken(jwtPayload);

  sendSuccess(
    res,
    {
      user: {
        id: newUser.id,
        email: newUser.email,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        role: newUser.role,
        organizationId: org.id,
        isActive: newUser.isActive,
        createdAt: newUser.createdAt.toISOString(),
      },
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
      },
      tokens: {
        accessToken,
        refreshToken,
        expiresIn: 3600,
      },
    },
    201
  );
}

interface LockoutState {
  failedAttempts: number;
  lockedUntil: number;
}
const lockoutMap = new Map<string, LockoutState>();

export function getAccountLockoutState(email: string): LockoutState {
  return lockoutMap.get(email.toLowerCase()) || { failedAttempts: 0, lockedUntil: 0 };
}

export function resetAccountLockout(email?: string): void {
  if (email) {
    lockoutMap.delete(email.toLowerCase());
  } else {
    lockoutMap.clear();
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  const parseResult = loginSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  const { email, password } = parseResult.data;
  const normalizedEmail = email.toLowerCase();
  const lockoutState = getAccountLockoutState(normalizedEmail);
  const now = Date.now();

  if (lockoutState.lockedUntil > now) {
    const remainingSeconds = Math.ceil((lockoutState.lockedUntil - now) / 1000);
    sendError(res, `Account temporarily locked due to excessive failed attempts. Please try again in ${remainingSeconds} seconds.`, 423);
    return;
  }

  // Query user directly from PostgreSQL
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { organization: true },
  });

  if (!user) {
    const attempts = lockoutState.failedAttempts + 1;
    if (attempts >= 5) {
      lockoutMap.set(normalizedEmail, { failedAttempts: attempts, lockedUntil: now + 15 * 60 * 1000 });
      sendError(res, 'Account locked: 5 consecutive failed login attempts exceeded. Locked for 15 minutes.', 423);
      return;
    }
    lockoutMap.set(normalizedEmail, { failedAttempts: attempts, lockedUntil: 0 });
    sendError(res, 'Invalid email or password credentials.', 401);
    return;
  }

  if (!user.isActive) {
    sendError(res, 'Account is inactive. Please contact your organization administrator.', 403);
    return;
  }

  const isValidPassword = await comparePassword(password, user.passwordHash);
  if (!isValidPassword) {
    const attempts = lockoutState.failedAttempts + 1;
    if (attempts >= 5) {
      lockoutMap.set(normalizedEmail, { failedAttempts: attempts, lockedUntil: now + 15 * 60 * 1000 });
      sendError(res, 'Account locked: 5 consecutive failed login attempts exceeded. Locked for 15 minutes.', 423);
      return;
    }
    lockoutMap.set(normalizedEmail, { failedAttempts: attempts, lockedUntil: 0 });
    sendError(res, `Invalid email or password credentials. (${5 - attempts} attempts remaining)`, 401);
    return;
  }

  // On successful login, clear lockout
  lockoutMap.delete(normalizedEmail);

  // Update lastLoginAt in PostgreSQL
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const jwtPayload = {
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
    organizationId: user.organizationId,
  };

  const accessToken = signAccessToken(jwtPayload);
  const refreshToken = signRefreshToken(jwtPayload);

  sendSuccess(res, {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      organizationId: user.organizationId,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    },
    organization: user.organization
      ? {
          id: user.organization.id,
          name: user.organization.name,
          slug: user.organization.slug,
        }
      : null,
    tokens: {
      accessToken,
      refreshToken,
      expiresIn: 3600,
    },
  });
}

export async function refreshToken(req: Request, res: Response): Promise<void> {
  const parseResult = refreshSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Refresh token required.', 400);
    return;
  }

  try {
    const payload = verifyRefreshToken(parseResult.data.refreshToken);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
    });

    if (!user || !user.isActive) {
      sendError(res, 'Invalid or revoked token.', 401);
      return;
    }

    const newAccessToken = signAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
      organizationId: user.organizationId,
    });

    sendSuccess(res, {
      accessToken: newAccessToken,
      expiresIn: 3600,
    });
  } catch (err) {
    sendError(res, 'Invalid or expired refresh token.', 401);
  }
}

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    sendError(res, 'Unauthorized', 401);
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    include: { organization: true },
  });

  if (!user) {
    sendError(res, 'User not found', 404);
    return;
  }

  sendSuccess(res, {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      organizationId: user.organizationId,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    },
    organization: user.organization
      ? {
          id: user.organization.id,
          name: user.organization.name,
          slug: user.organization.slug,
        }
      : null,
  });
}
