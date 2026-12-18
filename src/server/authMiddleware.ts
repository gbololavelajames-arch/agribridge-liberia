import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { getDb } from '../db/index.ts';
import { profiles, roles, userApprovals, userRoles } from '../db/schema.ts';
import { and, desc, eq } from 'drizzle-orm';
import type { RoleCode } from '../shared/liberiaData.ts';

export function isJwtSecretConfigured(): boolean {
  const configured = process.env.JWT_SECRET?.trim();
  return Boolean(configured && configured.length >= 16);
}

function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (!configured || configured.length < 16) {
    throw new Error(
      'Configuration error: JWT_SECRET environment variable (minimum 16 characters) is required.'
    );
  }
  return configured;
}

export const SESSION_COOKIE_NAME = 'agribridge_session';

export interface SessionPayload {
  userId: string;
  roleCode: RoleCode;
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    email: string;
    fullName: string;
    roleCode: RoleCode;
    approvalStatus: string;
    countyId: string | null;
    isActive: boolean;
  };
}

export function signSessionToken(payload: SessionPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as SessionPayload;
    if (typeof decoded?.userId !== 'string' || !decoded.userId) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';

  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    path: '/',
  });
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }

  const requestedWith = req.headers['x-requested-with'];
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;

  if (requestedWith === 'AgriBridge-Client') {
    next();
    return;
  }

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }

  res.status(403).json({ error: 'CSRF verification failed.' });
}

export async function resolveUserRoleAndApproval(userId: string): Promise<{
  roleCode: RoleCode;
  approvalStatus: string;
}> {
  const db = getDb();
  if (!db) return { roleCode: 'farmer', approvalStatus: 'pending' };

  const [roleRow] = await db
    .select({ code: roles.code, requiresApproval: roles.requiresApproval })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(and(eq(userRoles.userId, userId), eq(userRoles.isActive, true)))
    .orderBy(desc(userRoles.createdAt))
    .limit(1);

  const [approvalRow] = await db
    .select({ status: userApprovals.status })
    .from(userApprovals)
    .where(eq(userApprovals.userId, userId))
    .orderBy(desc(userApprovals.submittedAt))
    .limit(1);

  const roleCode = (roleRow?.code ?? 'farmer') as RoleCode;
  const approvalStatus =
    roleCode === 'super_admin'
      ? 'approved'
      : approvalRow?.status ?? (roleRow?.requiresApproval ? 'pending' : 'approved');

  return { roleCode, approvalStatus };
}

export async function attachAuthUser(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const db = getDb();
  if (!db) {
    next();
    return;
  }

  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] || null;
  const token = bearerToken || cookieToken;

  if (!token) {
    next();
    return;
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    next();
    return;
  }

  try {
    const [user] = await db
      .select({
        id: profiles.id,
        email: profiles.email,
        fullName: profiles.fullName,
        countyId: profiles.countyId,
        isActive: profiles.isActive,
      })
      .from(profiles)
      .where(eq(profiles.id, payload.userId))
      .limit(1);

    if (user && user.isActive) {
      const { roleCode, approvalStatus } = await resolveUserRoleAndApproval(user.id);
      req.authUser = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        roleCode,
        approvalStatus,
        countyId: user.countyId,
        isActive: user.isActive,
      };
    }
  } catch (err) {
    console.error('[Auth] Error loading session profile:', err instanceof Error ? err.message : err);
  }

  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}

export function requireApprovedUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.approvalStatus !== 'approved') {
    res.status(403).json({
      error:
        'Your account is awaiting administrator approval. You may edit your Universal Profile and Profile Picture in the meantime.',
    });
    return;
  }
  next();
}

export function requireRoles(allowedRoles: RoleCode[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.authUser.approvalStatus !== 'approved') {
      res.status(403).json({ error: 'Account approval is required for this workspace action.' });
      return;
    }
    if (req.authUser.roleCode !== 'super_admin' && !allowedRoles.includes(req.authUser.roleCode)) {
      res.status(403).json({ error: 'Your role does not have permission for this action.' });
      return;
    }
    next();
  };
}
