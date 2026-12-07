import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../config/database';
import { mapUser, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';
import { authenticate, signUserToken } from '../middleware/auth.middleware';
import { ROLE_PERMISSIONS, UserRole } from '../config/rbac';

const router = Router();

function maskPhone(phone: string): string {
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 4)}****${digits.slice(-4)}`;
}

async function findActiveUserByLoginId(identifier: string) {
  const raw = identifier.trim();
  if (!raw) return null;
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { employeeId: raw.toUpperCase() },
        { email: raw.toLowerCase() },
        { id: raw.toUpperCase() },
      ],
    },
  });
  return user && user.isActive ? user : null;
}

router.get('/users', async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });
    res.json(users.map(mapUser));
  } catch (err) {
    next(err);
  }
});

// Step 1 of OTP Login: Request 6-digit OTP
router.post('/request-otp', async (req, res, next) => {
  try {
    const { employeeId, loginId, phone } = req.body as {
      employeeId?: string;
      loginId?: string;
      phone?: string;
    };
    const identifier = loginId || employeeId;
    if (!identifier) {
      return res.status(400).json({ error: 'Login ID (Employee ID or Email) is required.' });
    }

    const user = await findActiveUserByLoginId(identifier);

    if (!user) {
      return res.status(404).json({ error: 'No active officer found with that Login ID.' });
    }

    if (phone) {
      const normalizedInput = phone.replace(/\D/g, '').slice(-10);
      const normalizedStored = user.phone.replace(/\D/g, '').slice(-10);
      if (normalizedInput && normalizedInput !== normalizedStored) {
        await recordAuditLog({
          user: user.name,
          role: user.role,
          action: `OTP request rejected: phone mismatch for ${user.employeeId}`,
          module: 'Authentication',
          ipDevice: req.ip || '10.24.1.10',
          status: 'WARNING',
        });
        return res.status(401).json({ error: 'Phone number does not match registered officer profile.' });
      }
    }

    // Invalidate previous unused OTPs for this employee
    await prisma.otpSession.updateMany({
      where: { employeeId: user.employeeId, used: false },
      data: { used: true },
    });

    const otpCode = String(crypto.randomInt(100000, 999999));
    const otpCodeHash = await bcrypt.hash(otpCode, 8);
    const otpSessionId = `OTP-${crypto.randomUUID()}`;
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await prisma.otpSession.create({
      data: {
        id: otpSessionId,
        userId: user.id,
        employeeId: user.employeeId,
        phone: user.phone,
        otpCodeHash,
        expiresAt,
      },
    });

    await recordAuditLog({
      user: user.name,
      role: user.role,
      action: `OTP dispatched to ${maskPhone(user.phone)} for ${user.employeeId}`,
      module: 'Authentication',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });

    res.json({
      otpSessionId,
      maskedPhone: maskPhone(user.phone),
      expiresInSeconds: 300,
      ...(process.env.NODE_ENV !== 'production' ? { devOtp: otpCode } : {}),
    });
  } catch (err) {
    next(err);
  }
});

// Step 2 of OTP Login: Verify OTP & issue JWT
router.post('/verify-otp', async (req, res, next) => {
  try {
    const { otpSessionId, otpCode } = req.body as { otpSessionId?: string; otpCode?: string };
    if (!otpSessionId || !otpCode) {
      return res.status(400).json({ error: 'OTP session and 6-digit OTP code are required.' });
    }

    const session = await prisma.otpSession.findUnique({
      where: { id: otpSessionId },
      include: { user: true },
    });

    if (!session || session.used || session.expiresAt < new Date()) {
      return res.status(401).json({ error: 'OTP expired or invalid. Please request a new OTP.' });
    }

    const valid = await bcrypt.compare(otpCode.trim(), session.otpCodeHash);
    if (!valid) {
      await recordAuditLog({
        user: session.user.name,
        role: session.user.role,
        action: `Failed OTP verification attempt for ${session.employeeId}`,
        module: 'Authentication',
        ipDevice: req.ip || '10.24.1.10',
        status: 'WARNING',
      });
      return res.status(401).json({ error: 'Incorrect OTP code.' });
    }

    await prisma.otpSession.update({
      where: { id: session.id },
      data: { used: true },
    });

    const role = session.user.role as UserRole;
    const token = signUserToken({
      userId: session.user.id,
      employeeId: session.user.employeeId,
      name: session.user.name,
      email: session.user.email,
      role,
    });

    const log = await recordAuditLog({
      user: session.user.name,
      role: session.user.role,
      action: `OTP-verified JWT login: ${session.user.name} (${session.user.role})`,
      module: 'Authentication',
      ipDevice: req.ip || '10.24.1.10 (Banka NIC Intranet)',
      status: 'SUCCESS',
    });

    res.json({
      token,
      user: mapUser(session.user),
      permissions: ROLE_PERMISSIONS[role] || [],
      auditLog: mapAuditLog(log),
    });
  } catch (err) {
    next(err);
  }
});

// Password / Passphrase Login
router.post('/login', async (req, res, next) => {
  try {
    const { userId, employeeId, loginId, password } = req.body as {
      userId?: string;
      employeeId?: string;
      loginId?: string;
      password?: string;
    };

    let user = null;
    if (userId) {
      const found = await prisma.user.findUnique({ where: { id: userId } });
      user = found && found.isActive ? found : null;
    } else if (loginId || employeeId) {
      user = await findActiveUserByLoginId(loginId || employeeId || '');
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid Login ID or inactive account.' });
    }

    if (!password) {
      return res.status(400).json({ error: 'Passphrase is required.' });
    }

    const passwordMatches = user.passwordHash
      ? await bcrypt.compare(password, user.passwordHash)
      : false;

    if (!passwordMatches) {
      await recordAuditLog({
        user: user.name,
        role: user.role,
        action: `Failed passphrase login attempt for ${user.employeeId}`,
        module: 'Authentication',
        ipDevice: req.ip || '10.24.1.10',
        status: 'WARNING',
      });
      return res.status(401).json({ error: 'Invalid passphrase.' });
    }

    const role = user.role as UserRole;
    const token = signUserToken({
      userId: user.id,
      employeeId: user.employeeId,
      name: user.name,
      email: user.email,
      role,
    });

    const log = await recordAuditLog({
      user: user.name,
      role: user.role,
      action: `Authenticated JWT login: ${user.name} (${user.role})`,
      module: 'Authentication',
      ipDevice: req.ip || '10.24.1.10 (Banka NIC Intranet)',
      status: 'SUCCESS',
    });

    res.json({
      token,
      user: mapUser(user),
      permissions: ROLE_PERMISSIONS[role] || [],
      auditLog: mapAuditLog(log),
    });
  } catch (err) {
    next(err);
  }
});

// Restore session from stored JWT
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
    });
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User session is no longer active.' });
    }
    const role = user.role as UserRole;
    res.json({
      user: mapUser(user),
      permissions: ROLE_PERMISSIONS[role] || [],
    });
  } catch (err) {
    next(err);
  }
});

// Evaluator / Admin Role Switch (issues a new signed JWT for the target role)
router.post('/switch-role', authenticate, async (req, res, next) => {
  try {
    const { userId } = req.body as { userId: string };
    const targetUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!targetUser || !targetUser.isActive) {
      return res.status(404).json({ error: 'Target user role not found.' });
    }

    const role = targetUser.role as UserRole;
    const token = signUserToken({
      userId: targetUser.id,
      employeeId: targetUser.employeeId,
      name: targetUser.name,
      email: targetUser.email,
      role,
    });

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `Switched active view role to: ${targetUser.name} (${targetUser.role})`,
      module: 'Settings',
      ipDevice: req.ip || '10.24.1.10 (Banka NIC Intranet)',
      status: 'SUCCESS',
    });

    res.json({
      token,
      user: mapUser(targetUser),
      permissions: ROLE_PERMISSIONS[role] || [],
      auditLog: mapAuditLog(log),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', authenticate, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }

    if (newPassword.trim().length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user || !user.isActive) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    const matches = user.passwordHash
      ? await bcrypt.compare(currentPassword, user.passwordHash)
      : false;

    if (!matches) {
      await recordAuditLog({
        user: user.name,
        role: user.role,
        action: `Failed password change attempt (wrong current password) for ${user.employeeId}`,
        module: 'Authentication',
        ipDevice: req.ip || '10.24.1.10',
        status: 'WARNING',
      });
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    const log = await recordAuditLog({
      user: user.name,
      role: user.role,
      action: `Password changed successfully for ${user.employeeId}`,
      module: 'Authentication',
      ipDevice: req.ip || '10.24.1.10 (Banka NIC Intranet)',
      status: 'SUCCESS',
    });

    res.json({
      ok: true,
      message: 'Password updated successfully.',
      auditLog: mapAuditLog(log),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `User logged out: ${req.user!.name}`,
      module: 'Authentication',
      ipDevice: req.ip || '10.24.1.10 (Banka NIC Intranet)',
      status: 'SUCCESS',
    });
    res.json({ ok: true, auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

export default router;
