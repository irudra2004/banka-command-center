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

export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') || 'http://localhost:4000/api';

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

async function apiRequest<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = 5000, ...fetchOptions } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      headers: {
        'Content-Type': 'application/json',
        ...(fetchOptions.headers || {}),
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`API ${res.status}: ${text || res.statusText}`);
    }

    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const commandApi = {
  health: () => apiRequest<{ status: string; database: string }>('/health', { timeoutMs: 2500 }),

  bootstrap: () => apiRequest<BootstrapPayload>('/bootstrap', { timeoutMs: 3000 }),

  login: (payload: { userId?: string; employeeId?: string }) =>
    apiRequest<{ user: User; auditLog: AuditLog }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: (payload: { userName?: string; userRole?: string }) =>
    apiRequest<{ ok: boolean; auditLog: AuditLog | null }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  switchRole: (userId: string) =>
    apiRequest<{ user: User; auditLog: AuditLog }>('/auth/switch-role', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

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

  createDuty: (
    duty: Omit<DutyAssignment, 'id'> & { actorName?: string; actorRole?: string }
  ) =>
    apiRequest<{ duty: DutyAssignment; personnel: Personnel | null; auditLog: AuditLog }>(
      '/duties',
      {
        method: 'POST',
        body: JSON.stringify(duty),
      }
    ),

  createGeofence: (
    zone: Omit<GeofenceZone, 'id'> & { actorName?: string; actorRole?: string }
  ) =>
    apiRequest<{ geofence: GeofenceZone; auditLog: AuditLog }>('/geofences', {
      method: 'POST',
      body: JSON.stringify(zone),
    }),

  createEvent: (
    eventData: Omit<SystemEvent, 'id' | 'deployedPersonnelCount' | 'activeIncidentsCount'> & {
      actorName?: string;
      actorRole?: string;
    }
  ) =>
    apiRequest<{ event: SystemEvent; auditLog: AuditLog }>('/events', {
      method: 'POST',
      body: JSON.stringify(eventData),
    }),

  reportIncident: (
    incident: Omit<Incident, 'id' | 'timeline'> & { actorName?: string; actorRole?: string }
  ) =>
    apiRequest<{ incident: Incident; alert: EmergencyAlert | null; auditLog: AuditLog }>(
      '/incidents',
      {
        method: 'POST',
        body: JSON.stringify(incident),
      }
    ),

  dispatchIncidentTeam: (
    incidentId: string,
    payload: { teamMembers: string[]; actorName?: string; actorRole?: string }
  ) =>
    apiRequest<{ incident: Incident; auditLog: AuditLog }>(
      `/incidents/${incidentId}/dispatch`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  resolveIncident: (
    incidentId: string,
    payload: { notes?: string; actorName?: string; actorRole?: string }
  ) =>
    apiRequest<{ incident: Incident; auditLog: AuditLog }>(
      `/incidents/${incidentId}/resolve`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  acknowledgeAlert: (
    alertId: string,
    payload: { actorName?: string; actorRole?: string }
  ) =>
    apiRequest<{ alert: EmergencyAlert; auditLog: AuditLog }>(
      `/alerts/${alertId}/acknowledge`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  escalateAlert: (
    alertId: string,
    payload: { actorName?: string; actorRole?: string }
  ) =>
    apiRequest<{ alert: EmergencyAlert; auditLog: AuditLog }>(
      `/alerts/${alertId}/escalate`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  sendBroadcast: (payload: {
    senderId: string;
    senderName: string;
    senderRole: string;
    recipientGroup: ChatMessage['recipientGroup'];
    text: string;
    isUrgent?: boolean;
  }) =>
    apiRequest<{ message: ChatMessage; auditLog: AuditLog }>('/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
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
