import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { hasPermission, Permission, UserRole } from '../config/rbac';
import { recordAuditLog } from '../utils/audit';

export interface AuthTokenPayload {
  userId: string;
  employeeId: string;
  name: string;
  email: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
    }
  }
}

const JWT_SECRET =
  process.env.JWT_SECRET || 'banka-command-dev-jwt-secret-change-in-production-2026';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

export function signUserToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyUserToken(token: string): AuthTokenPayload {
  return jwt.verify(token, JWT_SECRET) as AuthTokenPayload;
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = verifyUserToken(token);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid token. Please log in again.' });
  }
}

export function requirePermission(permission: Permission) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (!hasPermission(req.user.role, permission)) {
      await recordAuditLog({
        user: req.user.name,
        role: req.user.role,
        action: `Blocked unauthorized attempt for permission [${permission}] on ${req.method} ${req.originalUrl}`,
        module: 'Authentication',
        ipDevice: req.ip || '10.24.1.10',
        status: 'CRITICAL_AUDIT',
      }).catch(() => undefined);

      return res.status(403).json({
        error: `Access denied: Role "${req.user.role}" lacks "${permission}" permission.`,
        requiredPermission: permission,
      });
    }

    next();
  };
}

export function requireRole(...roles: UserRole[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (!roles.includes(req.user.role)) {
      await recordAuditLog({
        user: req.user.name,
        role: req.user.role,
        action: `Blocked unauthorized role access on ${req.method} ${req.originalUrl}`,
        module: 'Authentication',
        ipDevice: req.ip || '10.24.1.10',
        status: 'CRITICAL_AUDIT',
      }).catch(() => undefined);

      return res.status(403).json({
        error: `Access denied: Requires one of [${roles.join(', ')}].`,
      });
    }

    next();
  };
}
