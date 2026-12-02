import { prisma } from '../config/database';

export async function recordAuditLog(params: {
  user: string;
  role: string;
  action: string;
  module: string;
  ipDevice?: string;
  status?: 'SUCCESS' | 'WARNING' | 'CRITICAL_AUDIT';
}) {
  const id = `LOG-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`;
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);

  return prisma.auditLog.create({
    data: {
      id,
      timestamp,
      user: params.user,
      role: params.role,
      action: params.action,
      module: params.module,
      ipDevice: params.ipDevice || '10.24.1.10 (Banka NIC Intranet)',
      status: params.status || 'SUCCESS',
    },
  });
}
