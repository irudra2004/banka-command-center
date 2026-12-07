import {
  User,
  Personnel,
  GeofenceZone,
  DutyAssignment,
  Incident,
  EmergencyAlert,
  VideoFeed,
  SystemEvent,
  AuditLog,
  ChatMessage,
} from '../types';
import { Permission } from '../utils/rbac';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') || 'http://localhost:4000/api';

export const SOCKET_BASE_URL = API_BASE_URL.replace(/\/api$/, '');

const TOKEN_STORAGE_KEY = 'banka_auth_token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted browsers
  }
}

export class ApiError extends Error {
  status: number;
  requiredPermission?: string;

  constructor(status: number, message: string, requiredPermission?: string) {
    super(message);
    this.status = status;
    this.requiredPermission = requiredPermission;
  }
}

export interface BootstrapPayload {
  users: User[];
  personnel: Personnel[];
  geofences: GeofenceZone[];
  dutyAssignments: DutyAssignment[];
  incidents: Incident[];
  emergencyAlerts: EmergencyAlert[];
  videoFeeds: VideoFeed[];
  events: SystemEvent[];
  auditLogs: AuditLog[];
  messages: ChatMessage[];
}

export interface AuthSessionResponse {
  token: string;
  user: User;
  permissions: Permission[];
  auditLog: AuditLog;
}

export interface RequestOtpResponse {
  otpSessionId: string;
  maskedPhone: string;
  expiresInSeconds: number;
  devOtp?: string;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number; skipAuth?: boolean } = {}
): Promise<T> {
  const { timeoutMs = 5000, skipAuth = false, ...fetchOptions } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const token = !skipAuth ? getAuthToken() : null;

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(fetchOptions.headers || {}),
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      let errMsg = res.statusText;
      let requiredPermission: string | undefined;
      try {
        const parsed = await res.json();
        if (parsed?.error) errMsg = parsed.error;
        if (parsed?.requiredPermission) requiredPermission = parsed.requiredPermission;
      } catch {
        const text = await res.text().catch(() => '');
        if (text) errMsg = text;
      }
      if (res.status === 401 && !skipAuth) {
        setAuthToken(null);
      }
      throw new ApiError(res.status, errMsg, requiredPermission);
    }

    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const commandApi = {
  health: () =>
    apiRequest<{ status: string; database: string }>('/health', {
      timeoutMs: 2500,
      skipAuth: true,
    }),

  getAuthUsers: () =>
    apiRequest<User[]>('/auth/users', { timeoutMs: 3000, skipAuth: true }),

  requestOtp: (payload: { employeeId?: string; loginId?: string; phone?: string }) =>
    apiRequest<RequestOtpResponse>('/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
    }),

  verifyOtp: (payload: { otpSessionId: string; otpCode: string }) =>
    apiRequest<AuthSessionResponse>('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
    }),

  login: (payload: { userId?: string; employeeId?: string; loginId?: string; password: string }) =>
    apiRequest<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiRequest<{ ok: boolean; message: string; auditLog: AuditLog }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => apiRequest<{ user: User; permissions: Permission[] }>('/auth/me'),

  logout: () =>
    apiRequest<{ ok: boolean; auditLog: AuditLog | null }>('/auth/logout', {
      method: 'POST',
    }),

  switchRole: (userId: string) =>
    apiRequest<AuthSessionResponse>('/auth/switch-role', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  bootstrap: () => apiRequest<BootstrapPayload>('/bootstrap', { timeoutMs: 3500 }),

  updatePersonnelLocation: (
    id: string,
    payload: {
      lat?: number;
      lng?: number;
      address?: string;
      batteryLevel?: number;
      networkStatus?: string;
      speedKmH?: number;
      headingDeg?: number;
    }
  ) =>
    apiRequest<Personnel>(`/personnel/${id}/location`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  createDuty: (duty: Omit<DutyAssignment, 'id'>) =>
    apiRequest<{ duty: DutyAssignment; personnel: Personnel | null; auditLog: AuditLog }>(
      '/duties',
      {
        method: 'POST',
        body: JSON.stringify(duty),
      }
    ),

  createGeofence: (zone: Omit<GeofenceZone, 'id'>) =>
    apiRequest<{ geofence: GeofenceZone; auditLog: AuditLog }>('/geofences', {
      method: 'POST',
      body: JSON.stringify(zone),
    }),

  createEvent: (
    eventData: Omit<SystemEvent, 'id' | 'deployedPersonnelCount' | 'activeIncidentsCount'>
  ) =>
    apiRequest<{ event: SystemEvent; auditLog: AuditLog }>('/events', {
      method: 'POST',
      body: JSON.stringify(eventData),
    }),

  reportIncident: (incident: Omit<Incident, 'id' | 'timeline'>) =>
    apiRequest<{ incident: Incident; alert: EmergencyAlert | null; auditLog: AuditLog }>(
      '/incidents',
      {
        method: 'POST',
        body: JSON.stringify(incident),
      }
    ),

  dispatchIncidentTeam: (incidentId: string, payload: { teamMembers: string[] }) =>
    apiRequest<{ incident: Incident; auditLog: AuditLog }>(
      `/incidents/${incidentId}/dispatch`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  resolveIncident: (incidentId: string, payload: { notes?: string }) =>
    apiRequest<{ incident: Incident; auditLog: AuditLog }>(
      `/incidents/${incidentId}/resolve`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  acknowledgeAlert: (alertId: string) =>
    apiRequest<{ alert: EmergencyAlert; auditLog: AuditLog }>(
      `/alerts/${alertId}/acknowledge`,
      {
        method: 'PUT',
      }
    ),

  escalateAlert: (alertId: string) =>
    apiRequest<{ alert: EmergencyAlert; auditLog: AuditLog }>(
      `/alerts/${alertId}/escalate`,
      {
        method: 'PUT',
      }
    ),

  sendBroadcast: (payload: {
    recipientGroup: ChatMessage['recipientGroup'];
    text: string;
    isUrgent?: boolean;
  }) =>
    apiRequest<{ message: ChatMessage; auditLog: AuditLog }>('/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleSimulation: (active?: boolean) =>
    apiRequest<{ active: boolean; auditLog: AuditLog }>('/demo/simulation/toggle', {
      method: 'POST',
      body: JSON.stringify({ active }),
    }),

  simulateBreach: () =>
    apiRequest<{ personnel: Personnel; alert: EmergencyAlert; auditLog: AuditLog }>(
      '/demo/simulate-breach',
      { method: 'POST' }
    ),

  simulateIncident: () =>
    apiRequest<{ incident: Incident; alert: EmergencyAlert; auditLog: AuditLog }>(
      '/demo/simulate-incident',
      { method: 'POST' }
    ),

  resetBaseline: () =>
    apiRequest<{ ok: boolean; auditLog: AuditLog }>('/demo/reset', {
      method: 'POST',
    }),
};
