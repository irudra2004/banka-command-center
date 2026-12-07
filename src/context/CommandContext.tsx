import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  User,
  UserRole,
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
import {
  INITIAL_USERS,
  INITIAL_PERSONNEL,
  INITIAL_GEOFENCES,
  INITIAL_DUTIES,
  INITIAL_INCIDENTS,
  INITIAL_ALERTS,
  INITIAL_VIDEO_FEEDS,
  INITIAL_EVENTS,
  INITIAL_AUDIT_LOGS,
  INITIAL_MESSAGES,
} from '../data/mockData';
import {
  commandApi,
  getAuthToken,
  setAuthToken,
  ApiError,
  RequestOtpResponse,
} from '../services/api';
import { createCommandSocket } from '../services/socket';
import {
  Permission,
  ROLE_PERMISSIONS,
  hasPermission,
  canAccessTab,
} from '../utils/rbac';

function upsertById<T extends { id: string }>(list: T[], item: T, prepend = true): T[] {
  const exists = list.some(entry => entry.id === item.id);
  if (exists) {
    return list.map(entry => (entry.id === item.id ? item : entry));
  }
  return prepend ? [item, ...list] : [...list, item];
}

interface CommandContextType {
  users: User[];
  currentUser: User | null;
  isAuthenticated: boolean;
  authMode: 'jwt' | 'demo';
  permissions: Permission[];
  can: (permission: Permission) => boolean;
  permissionError: string | null;
  clearPermissionError: () => void;

  realtimeStatus: 'connected' | 'connecting' | 'offline';
  connectedClients: number;

  login: (userId: string) => void;
  loginWithCredentials: (loginId: string, password: string) => Promise<void>;
  requestOtp: (loginId: string, phone?: string) => Promise<RequestOtpResponse>;
  verifyOtp: (otpSessionId: string, otpCode: string, fallbackEmployeeId?: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<string>;
  logout: () => void;
  switchRole: (roleUser: User) => void;

  apiMode: 'connecting' | 'live' | 'fallback';
  refreshFromBackend: () => Promise<void>;

  activeTab: string;
  setActiveTab: (tab: string) => void;

  personnel: Personnel[];
  selectedPersonnel: Personnel | null;
  setSelectedPersonnel: (p: Personnel | null) => void;

  geofences: GeofenceZone[];
  selectedGeofence: GeofenceZone | null;
  setSelectedGeofence: (g: GeofenceZone | null) => void;

  dutyAssignments: DutyAssignment[];
  selectedDuty: DutyAssignment | null;
  setSelectedDuty: (d: DutyAssignment | null) => void;

  incidents: Incident[];
  selectedIncident: Incident | null;
  setSelectedIncident: (inc: Incident | null) => void;

  emergencyAlerts: EmergencyAlert[];
  videoFeeds: VideoFeed[];
  events: SystemEvent[];
  auditLogs: AuditLog[];
  messages: ChatMessage[];

  // Simulation controls
  demoSimulationActive: boolean;
  toggleDemoSimulation: () => void;
  triggerSimulatedBreach: () => void;
  triggerSimulatedIncident: () => void;
  resetDemoData: () => void;

  // Actions
  addDutyAssignment: (duty: Omit<DutyAssignment, 'id'>) => void;
  addGeofence: (zone: Omit<GeofenceZone, 'id'>) => void;
  addEvent: (event: Omit<SystemEvent, 'id' | 'deployedPersonnelCount' | 'activeIncidentsCount'>) => void;
  reportIncident: (incident: Omit<Incident, 'id' | 'timeline'>) => void;
  acknowledgeAlert: (alertId: string) => void;
  escalateAlert: (alertId: string) => void;
  assignResponseTeam: (incidentId: string, teamMembers: string[]) => void;
  resolveIncident: (incidentId: string, notes?: string) => void;
  sendEmergencyBroadcast: (text: string, recipientGroup: ChatMessage['recipientGroup']) => void;

  currentTime: string;
  notificationCount: number;
}

const CommandContext = createContext<CommandContextType | undefined>(undefined);

export const CommandProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'jwt' | 'demo'>('demo');
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [apiMode, setApiMode] = useState<'connecting' | 'live' | 'fallback'>('connecting');
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'connecting' | 'offline'>('offline');
  const [connectedClients, setConnectedClients] = useState<number>(0);
  const [activeTab, setActiveTabState] = useState<string>('overview');

  const [personnel, setPersonnel] = useState<Personnel[]>(INITIAL_PERSONNEL);
  const [selectedPersonnel, setSelectedPersonnel] = useState<Personnel | null>(null);

  const [geofences, setGeofences] = useState<GeofenceZone[]>(INITIAL_GEOFENCES);
  const [selectedGeofence, setSelectedGeofence] = useState<GeofenceZone | null>(null);

  const [dutyAssignments, setDutyAssignments] = useState<DutyAssignment[]>(INITIAL_DUTIES);
  const [selectedDuty, setSelectedDuty] = useState<DutyAssignment | null>(null);

  const [incidents, setIncidents] = useState<Incident[]>(INITIAL_INCIDENTS);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);

  const [emergencyAlerts, setEmergencyAlerts] = useState<EmergencyAlert[]>(INITIAL_ALERTS);
  const [videoFeeds, setVideoFeeds] = useState<VideoFeed[]>(INITIAL_VIDEO_FEEDS);
  const [events, setEvents] = useState<SystemEvent[]>(INITIAL_EVENTS);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);

  const [demoSimulationActive, setDemoSimulationActive] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<string>('');

  const [demoOtpStore, setDemoOtpStore] = useState<Record<string, { employeeId: string; code: string }>>({});

  const clearPermissionError = useCallback(() => setPermissionError(null), []);

  const handleApiError = useCallback((err: unknown) => {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        setAuthToken(null);
        setIsAuthenticated(false);
        setCurrentUser(null);
        setPermissions([]);
        setAuthMode('demo');
        setRealtimeStatus('offline');
        setPermissionError('Session expired or invalid. Please authenticate again.');
        return;
      }
      if (err.status === 403) {
        setPermissionError(err.message);
        return;
      }
    }
    setPermissionError(err instanceof Error ? err.message : 'Request failed');
  }, []);

  const can = useCallback(
    (permission: Permission) => {
      if (permissions.length > 0) return permissions.includes(permission);
      return hasPermission(currentUser?.role, permission);
    },
    [permissions, currentUser]
  );

  const setActiveTab = useCallback(
    (tab: string) => {
      if (currentUser && !canAccessTab(currentUser.role, tab)) {
        setPermissionError(
          `Access restricted: "${currentUser.role}" cannot open "${tab}" module.`
        );
        return;
      }
      setActiveTabState(tab);
    },
    [currentUser]
  );

  const refreshFromBackend = useCallback(async () => {
    const payload = await commandApi.bootstrap();
    setUsers(payload.users);
    setPersonnel(payload.personnel);
    setGeofences(payload.geofences);
    setDutyAssignments(payload.dutyAssignments);
    setIncidents(payload.incidents);
    setEmergencyAlerts(payload.emergencyAlerts);
    setVideoFeeds(payload.videoFeeds);
    setEvents(payload.events);
    setAuditLogs(payload.auditLogs);
    setMessages(payload.messages);
    setApiMode('live');
  }, []);

  // Initialize connection & restore JWT session on mount
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        await commandApi.health();
        const availableUsers = await commandApi.getAuthUsers();
        if (!mounted) return;
        setUsers(availableUsers);
        setApiMode('live');

        const token = getAuthToken();
        if (token) {
          try {
            const session = await commandApi.me();
            if (!mounted) return;
            setCurrentUser(session.user);
            setPermissions(session.permissions);
            setAuthMode('jwt');
            setIsAuthenticated(true);
            await refreshFromBackend();
          } catch {
            setAuthToken(null);
            if (!mounted) return;
            setIsAuthenticated(false);
            setCurrentUser(null);
          }
        }
      } catch {
        if (!mounted) return;
        setApiMode('fallback');
      }
    };
    void init();
    return () => {
      mounted = false;
    };
  }, [refreshFromBackend]);

  // Phase 3: Real-Time WebSocket connection (Socket.IO)
  useEffect(() => {
    const token = getAuthToken();
    if (!isAuthenticated || apiMode !== 'live' || authMode !== 'jwt' || !token) {
      setRealtimeStatus('offline');
      setConnectedClients(0);
      return;
    }

    setRealtimeStatus('connecting');
    const socket = createCommandSocket(token);

    socket.on('connect', () => {
      setRealtimeStatus('connected');
    });

    socket.on('disconnect', () => {
      setRealtimeStatus('connecting');
    });

    socket.on('connect_error', () => {
      setRealtimeStatus('offline');
    });

    socket.on('clients_count', (data: { count: number }) => {
      setConnectedClients(data.count);
    });

    socket.on('simulation_state', (data: { active: boolean }) => {
      setDemoSimulationActive(Boolean(data.active));
    });

    socket.on('location_update', (updatedPerson: Personnel) => {
      setPersonnel(prev => upsertById(prev, updatedPerson, false));
      setSelectedPersonnel(prev => (prev?.id === updatedPerson.id ? updatedPerson : prev));
    });

    socket.on('event_created', (newEv: SystemEvent) => {
      setEvents(prev => upsertById(prev, newEv, true));
    });

    socket.on('event_updated', (updEv: SystemEvent) => {
      setEvents(prev => upsertById(prev, updEv, true));
    });

    socket.on('event_deleted', (data: { id: string }) => {
      setEvents(prev => prev.filter(e => e.id !== data.id));
    });

    socket.on('duty_created', (newDuty: DutyAssignment) => {
      setDutyAssignments(prev => upsertById(prev, newDuty, true));
    });

    socket.on('duty_updated', (updDuty: DutyAssignment) => {
      setDutyAssignments(prev => upsertById(prev, updDuty, true));
    });

    socket.on('geofence_created', (newZone: GeofenceZone) => {
      setGeofences(prev => upsertById(prev, newZone, false));
    });

    socket.on('geofence_updated', (updZone: GeofenceZone) => {
      setGeofences(prev => upsertById(prev, updZone, false));
      setSelectedGeofence(prev => (prev?.id === updZone.id ? updZone : prev));
    });

    socket.on('geofence_deleted', (data: { id: string }) => {
      setGeofences(prev => prev.filter(z => z.id !== data.id));
    });

    socket.on('incident_created', (newInc: Incident) => {
      setIncidents(prev => upsertById(prev, newInc, true));
    });

    socket.on('incident_updated', (updInc: Incident) => {
      setIncidents(prev => upsertById(prev, updInc, true));
      setSelectedIncident(prev => (prev?.id === updInc.id ? updInc : prev));
    });

    socket.on('alert_created', (newAlert: EmergencyAlert) => {
      setEmergencyAlerts(prev => upsertById(prev, newAlert, true));
    });

    socket.on('alert_updated', (updAlert: EmergencyAlert) => {
      setEmergencyAlerts(prev => upsertById(prev, updAlert, true));
    });

    socket.on('message_created', (newMsg: ChatMessage) => {
      setMessages(prev => upsertById(prev, newMsg, true));
    });

    socket.on('video_feed_updated', (updFeed: VideoFeed) => {
      setVideoFeeds(prev => upsertById(prev, updFeed, false));
    });

    socket.on('audit_log_created', (newLog: AuditLog) => {
      setAuditLogs(prev => upsertById(prev, newLog, true));
    });

    socket.on('baseline_reset', () => {
      setSelectedPersonnel(null);
      setSelectedIncident(null);
      setSelectedGeofence(null);
      setDemoSimulationActive(false);
      void refreshFromBackend();
    });

    return () => {
      socket.disconnect();
      setRealtimeStatus('offline');
    };
  }, [isAuthenticated, apiMode, authMode, currentUser?.id, refreshFromBackend]);

  // Clock in IST
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const options: Intl.DateTimeFormatOptions = {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
      };
      setCurrentTime(new Intl.DateTimeFormat('en-IN', options).format(now) + ' IST');
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const addAuditLog = useCallback(
    (action: string, module: AuditLog['module'], status: AuditLog['status'] = 'SUCCESS') => {
      const newLog: AuditLog = {
        id: `LOG-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
        user: currentUser ? currentUser.name : 'System Automated Daemon',
        role: currentUser ? currentUser.role : 'System',
        action,
        module,
        ipDevice: '10.24.1.10 (Banka NIC Intranet)',
        status,
      };
      setAuditLogs(prev => [newLog, ...prev]);
    },
    [currentUser]
  );

  const applyAuthenticatedUser = useCallback(
    (user: User, perms?: Permission[], mode: 'jwt' | 'demo' = 'demo') => {
      const resolvedPerms = perms || ROLE_PERMISSIONS[user.role as UserRole] || [];
      setCurrentUser(user);
      setPermissions(resolvedPerms);
      setAuthMode(mode);
      setIsAuthenticated(true);
      setPermissionError(null);
      setActiveTabState(prev => (canAccessTab(user.role, prev) ? prev : 'overview'));
    },
    []
  );

  const findUserByLoginId = (identifier: string): User | undefined => {
    const raw = identifier.trim();
    if (!raw) return undefined;
    const upper = raw.toUpperCase();
    const lower = raw.toLowerCase();
    return users.find(
      usr =>
        usr.employeeId.toUpperCase() === upper ||
        usr.email.toLowerCase() === lower ||
        usr.id.toUpperCase() === upper
    );
  };

  const getDemoPasswordsMap = (): Record<string, string> => {
    try {
      const saved = localStorage.getItem('banka_demo_passwords');
      return saved ? (JSON.parse(saved) as Record<string, string>) : {};
    } catch {
      return {};
    }
  };

  const loginWithCredentials = async (loginId: string, password: string) => {
    if (apiMode === 'live') {
      const res = await commandApi.login({ loginId: loginId.trim(), password });
      setAuthToken(res.token);
      applyAuthenticatedUser(res.user, res.permissions, 'jwt');
      await refreshFromBackend();
      return;
    }

    const u = findUserByLoginId(loginId);
    if (!u) {
      throw new Error('No active officer found with that Login ID.');
    }
    const demoPasswords = getDemoPasswordsMap();
    const expectedPassword = demoPasswords[u.id] || 'Banka@2026';
    if (!password || password !== expectedPassword) {
      throw new Error('Invalid password. Check your Login ID and passphrase.');
    }
    applyAuthenticatedUser(u, undefined, 'demo');
    addAuditLog(`Demo login: ${u.name} (${u.role})`, 'Authentication', 'SUCCESS');
  };

  const requestOtp = async (loginId: string, phone?: string): Promise<RequestOtpResponse> => {
    if (apiMode === 'live') {
      return commandApi.requestOtp({ loginId: loginId.trim(), phone });
    }

    const u = findUserByLoginId(loginId);
    if (!u) {
      throw new Error('No active officer found with that Login ID.');
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const otpSessionId = `DEMO-OTP-${Date.now()}`;
    setDemoOtpStore(prev => ({
      ...prev,
      [otpSessionId]: { employeeId: u.employeeId, code },
    }));
    return {
      otpSessionId,
      maskedPhone: '+91 ****0001',
      expiresInSeconds: 300,
      devOtp: code,
    };
  };

  const verifyOtp = async (otpSessionId: string, otpCode: string, fallbackEmployeeId?: string) => {
    if (apiMode === 'live') {
      const res = await commandApi.verifyOtp({ otpSessionId, otpCode });
      setAuthToken(res.token);
      applyAuthenticatedUser(res.user, res.permissions, 'jwt');
      await refreshFromBackend();
      return;
    }

    const entry = demoOtpStore[otpSessionId];
    if (!entry || entry.code !== otpCode.trim()) {
      throw new Error('Invalid or expired OTP code.');
    }
    const u =
      users.find(usr => usr.employeeId === entry.employeeId) ||
      (fallbackEmployeeId ? findUserByLoginId(fallbackEmployeeId) : undefined) ||
      users[0];
    applyAuthenticatedUser(u, undefined, 'demo');
    addAuditLog(`OTP-verified demo login: ${u.name} (${u.role})`, 'Authentication', 'SUCCESS');
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<string> => {
    if (!currentUser) {
      throw new Error('You must be signed in to change your password.');
    }

    if (apiMode === 'live' && getAuthToken()) {
      const res = await commandApi.changePassword({ currentPassword, newPassword });
      setAuditLogs(prev => upsertById(prev, res.auditLog, true));
      return res.message;
    }

    const demoPasswords = getDemoPasswordsMap();
    const expectedPassword = demoPasswords[currentUser.id] || 'Banka@2026';
    if (currentPassword !== expectedPassword) {
      throw new Error('Current password is incorrect.');
    }
    try {
      localStorage.setItem(
        'banka_demo_passwords',
        JSON.stringify({ ...demoPasswords, [currentUser.id]: newPassword })
      );
    } catch {
      // Ignore storage failures
    }
    addAuditLog(`Password updated for ${currentUser.employeeId}`, 'Authentication', 'SUCCESS');
    return 'Password updated successfully.';
  };

  const login = (userId: string) => {
    const u = users.find(usr => usr.id === userId) || users[0];
    if (apiMode === 'live') {
      void commandApi
        .login({ userId: u.id, password: 'Banka@2026' })
        .then(async res => {
          setAuthToken(res.token);
          applyAuthenticatedUser(res.user, res.permissions, 'jwt');
          await refreshFromBackend();
        })
        .catch(handleApiError);
      return;
    }
    applyAuthenticatedUser(u, undefined, 'demo');
    addAuditLog(`User logged in: ${u.name} (${u.role})`, 'Authentication', 'SUCCESS');
  };

  const logout = () => {
    const userToLog = currentUser;
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi.logout().catch(() => undefined);
    }
    setAuthToken(null);
    setIsAuthenticated(false);
    setCurrentUser(null);
    setPermissions([]);
    setAuthMode('demo');
    setRealtimeStatus('offline');
    setActiveTabState('overview');
    if (userToLog) {
      addAuditLog(`User logged out: ${userToLog.name}`, 'Authentication', 'SUCCESS');
    }
  };

  const switchRole = (roleUser: User) => {
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .switchRole(roleUser.id)
        .then(async res => {
          setAuthToken(res.token);
          applyAuthenticatedUser(res.user, res.permissions, 'jwt');
          await refreshFromBackend();
        })
        .catch(handleApiError);
      return;
    }
    applyAuthenticatedUser(roleUser, undefined, 'demo');
    addAuditLog(`Switched active view role to: ${roleUser.role}`, 'Settings', 'SUCCESS');
  };

  // Local fallback Demo Simulation Heartbeat (only runs when backend is offline)
  useEffect(() => {
    if (!demoSimulationActive || apiMode === 'live') return;

    const timer = setInterval(() => {
      setPersonnel(prev =>
        prev.map(p => {
          if (p.dutyStatus === 'Offline') return p;
          const dLat = (Math.random() - 0.48) * 0.0006;
          const dLng = (Math.random() - 0.48) * 0.0006;
          const newLat = p.currentLocation.lat + dLat;
          const newLng = p.currentLocation.lng + dLng;
          const batteryDrain = Math.random() > 0.85 ? Math.max(5, p.batteryLevel - 1) : p.batteryLevel;
          const newSpeed =
            p.dutyStatus === 'Moving'
              ? +(Math.random() * 8 + 3).toFixed(1)
              : +(Math.random() * 2).toFixed(1);

          return {
            ...p,
            currentLocation: {
              ...p.currentLocation,
              lat: newLat,
              lng: newLng,
            },
            batteryLevel: batteryDrain,
            speedKmH: newSpeed,
            lastUpdate: 'Just now',
          };
        })
      );
    }, 3000);

    return () => clearInterval(timer);
  }, [demoSimulationActive, apiMode]);

  const toggleDemoSimulation = () => {
    if (!can('demo:simulate')) {
      setPermissionError(`Role "${currentUser?.role}" is not authorized to control telemetry simulation.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .toggleSimulation(!demoSimulationActive)
        .then(res => {
          setDemoSimulationActive(res.active);
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }

    setDemoSimulationActive(prev => {
      const next = !prev;
      addAuditLog(
        next ? 'Demo Simulation Started - Live GPS drift active' : 'Demo Simulation Paused',
        'Live Tracking',
        'SUCCESS'
      );
      return next;
    });
  };

  const triggerSimulatedBreach = () => {
    if (!can('demo:simulate')) {
      setPermissionError(`Role "${currentUser?.role}" is not authorized to run simulation drills.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .simulateBreach()
        .then(res => {
          setPersonnel(prev => upsertById(prev, res.personnel, false));
          setEmergencyAlerts(prev => upsertById(prev, res.alert, true));
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    triggerSimulatedBreachLocal();
  };

  const triggerSimulatedBreachLocal = () => {
    const targetId = 'OFF-1042';
    setPersonnel(prev =>
      prev.map(p => {
        if (p.id === targetId) {
          return {
            ...p,
            dutyStatus: 'Outside Duty Zone',
            locationStatus: 'Violated (+350m)',
            distanceFromAssignedZone: 480,
            currentLocation: {
              ...p.currentLocation,
              lat: 24.7645,
              lng: 86.8335,
              address: 'NH-333 Northern Deviation (+480m from Zone Perimeter)',
            },
          };
        }
        return p;
      })
    );

    const newAlert: EmergencyAlert = {
      id: `ALERT-${Date.now().toString().slice(-3)}`,
      title: 'CRITICAL ALERT: Live Geofence Boundary Breach',
      type: 'Geofence Breach',
      severity: 'Critical',
      location: 'NH-333 Northern Deviation, Katoria Outer Belt',
      lat: 24.7645,
      lng: 86.8335,
      time: 'Just now',
      reportingOfficer: 'Automated Geofence Radar',
      personnelId: targetId,
      status: 'Unacknowledged',
      details:
        'Officer Insp. Rajesh Kumar Singh has exceeded the 100m geofence tolerance buffer by 480 meters. Supervisor action required.',
    };

    setEmergencyAlerts(prev => [newAlert, ...prev]);
    addAuditLog('Geofence breach detected for Insp. Rajesh Kumar Singh (+480m)', 'Geofencing', 'WARNING');
  };

  const triggerSimulatedIncident = () => {
    if (!can('demo:simulate')) {
      setPermissionError(`Role "${currentUser?.role}" is not authorized to run simulation drills.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .simulateIncident()
        .then(res => {
          setIncidents(prev => upsertById(prev, res.incident, true));
          setEmergencyAlerts(prev => upsertById(prev, res.alert, true));
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    triggerSimulatedIncidentLocal();
  };

  const triggerSimulatedIncidentLocal = () => {
    const newInc: Incident = {
      id: `INC-2026-${Math.floor(100 + Math.random() * 900)}`,
      title: 'Water Cordon Overcrowding at Papaharini Sarovar',
      category: 'Crowd Management',
      severity: 'High',
      status: 'Reported',
      location: {
        lat: 24.8105,
        lng: 87.0255,
        address: 'Papaharini Lake South Pier, Mandar Hill Precinct',
      },
      zoneId: 'ZONE-02',
      zoneName: 'Mandar Hill Pilgrimage & Fair Precinct',
      reportedBy: 'SI Manoj Pandey (OFF-1055)',
      reportedTime: 'Just now',
      responseTeam: ['SDRF Rescue Squad-1', 'Bousi Police Post'],
      description:
        'Devotee surge along wooden barriers at sacred water bank. Reinforcement needed to control single-file bathing.',
      timeline: [
        {
          id: `TL-${Date.now()}`,
          time: 'Just now',
          action: 'Emergency reported via Mobile Telemetry',
          actor: 'SI Manoj Pandey',
        },
      ],
    };

    const newAlert: EmergencyAlert = {
      id: `ALERT-${Date.now().toString().slice(-3)}`,
      title: `URGENT INCIDENT: ${newInc.title}`,
      type: 'Critical Incident',
      severity: 'Critical',
      location: newInc.location.address,
      lat: newInc.location.lat,
      lng: newInc.location.lng,
      time: 'Just now',
      reportingOfficer: newInc.reportedBy,
      incidentId: newInc.id,
      status: 'Unacknowledged',
      details: newInc.description,
    };

    setIncidents(prev => [newInc, ...prev]);
    setEmergencyAlerts(prev => [newAlert, ...prev]);
    addAuditLog(`New incident reported: ${newInc.title} at ${newInc.location.address}`, 'Incident Response', 'WARNING');
  };

  const resetDemoData = () => {
    if (!can('demo:simulate')) {
      setPermissionError(`Role "${currentUser?.role}" is not authorized to reset baseline data.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .resetBaseline()
        .then(() => refreshFromBackend())
        .catch(handleApiError);
      return;
    }
    resetDemoDataLocal();
  };

  const resetDemoDataLocal = () => {
    setUsers(INITIAL_USERS);
    setPersonnel(INITIAL_PERSONNEL);
    setGeofences(INITIAL_GEOFENCES);
    setDutyAssignments(INITIAL_DUTIES);
    setIncidents(INITIAL_INCIDENTS);
    setEmergencyAlerts(INITIAL_ALERTS);
    setVideoFeeds(INITIAL_VIDEO_FEEDS);
    setEvents(INITIAL_EVENTS);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setMessages(INITIAL_MESSAGES);
    setSelectedPersonnel(null);
    setSelectedIncident(null);
    setSelectedGeofence(null);
    addAuditLog('System demo dataset restored to baseline', 'Settings', 'SUCCESS');
  };

  const addDutyAssignment = (duty: Omit<DutyAssignment, 'id'>) => {
    if (!can('duties:write')) {
      setPermissionError(`Access denied: "${currentUser?.role}" cannot create duty assignments.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .createDuty(duty)
        .then(res => {
          setDutyAssignments(prev => upsertById(prev, res.duty, true));
          if (res.personnel) {
            setPersonnel(prev => upsertById(prev, res.personnel!, false));
          }
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    addDutyAssignmentLocal(duty);
  };

  const addDutyAssignmentLocal = (duty: Omit<DutyAssignment, 'id'>) => {
    const newId = `DUTY-2026-${Math.floor(100 + Math.random() * 900)}`;
    const newDuty: DutyAssignment = { ...duty, id: newId };
    setDutyAssignments(prev => [newDuty, ...prev]);

    setPersonnel(prev =>
      prev.map(p => {
        if (p.id === duty.personnelId) {
          return {
            ...p,
            assignedDutyId: newId,
            assignedDutyTitle: duty.title,
            assignedZoneId: duty.zoneId,
            assignedZoneName: duty.zoneName,
            assignedEvent: duty.eventName,
            dutyStatus: 'On Duty',
          };
        }
        return p;
      })
    );

    addAuditLog(`Duty assignment created: ${duty.title} for ${duty.personnelName}`, 'Duty Assignment', 'SUCCESS');
  };

  const addGeofence = (zone: Omit<GeofenceZone, 'id'>) => {
    if (!can('geofences:write')) {
      setPermissionError(`Access denied: "${currentUser?.role}" cannot define geofence boundaries.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .createGeofence(zone)
        .then(res => {
          setGeofences(prev => upsertById(prev, res.geofence, false));
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    addGeofenceLocal(zone);
  };

  const addGeofenceLocal = (zone: Omit<GeofenceZone, 'id'>) => {
    const newId = `ZONE-0${geofences.length + 1}`;
    const newZone: GeofenceZone = { ...zone, id: newId };
    setGeofences(prev => [...prev, newZone]);
    addAuditLog(`Geofence boundary defined: ${zone.name}`, 'Geofencing', 'SUCCESS');
  };

  const addEvent = (
    eventData: Omit<SystemEvent, 'id' | 'deployedPersonnelCount' | 'activeIncidentsCount'>
  ) => {
    if (!can('events:write')) {
      setPermissionError(`Access denied: "${currentUser?.role}" cannot create district events.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .createEvent(eventData)
        .then(res => {
          setEvents(prev => upsertById(prev, res.event, true));
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    addEventLocal(eventData);
  };

  const addEventLocal = (
    eventData: Omit<SystemEvent, 'id' | 'deployedPersonnelCount' | 'activeIncidentsCount'>
  ) => {
    const newId = `EVT-0${events.length + 1}`;
    const newEvent: SystemEvent = {
      ...eventData,
      id: newId,
      deployedPersonnelCount: 0,
      activeIncidentsCount: 0,
    };
    setEvents(prev => [newEvent, ...prev]);
    addAuditLog(`New major operation added: ${eventData.name}`, 'Settings', 'SUCCESS');
  };

  const reportIncident = (incident: Omit<Incident, 'id' | 'timeline'>) => {
    if (!can('incidents:create')) {
      setPermissionError(`Access denied: "${currentUser?.role}" cannot report operational incidents.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .reportIncident(incident)
        .then(res => {
          setIncidents(prev => upsertById(prev, res.incident, true));
          if (res.alert) {
            setEmergencyAlerts(prev => upsertById(prev, res.alert!, true));
          }
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    reportIncidentLocal(incident);
  };

  const reportIncidentLocal = (incident: Omit<Incident, 'id' | 'timeline'>) => {
    const newId = `INC-2026-${Math.floor(100 + Math.random() * 900)}`;
    const newIncident: Incident = {
      ...incident,
      id: newId,
      timeline: [
        {
          id: 'TL-1',
          time: 'Just now',
          action: 'Incident registered in Command Control System',
          actor: currentUser ? currentUser.name : incident.reportedBy,
        },
      ],
    };
    setIncidents(prev => [newIncident, ...prev]);

    if (incident.severity === 'High' || incident.severity === 'Critical') {
      const alert: EmergencyAlert = {
        id: `ALERT-${Date.now().toString().slice(-3)}`,
        title: `${incident.severity.toUpperCase()} ALERT: ${incident.title}`,
        type: 'Critical Incident',
        severity: incident.severity === 'Critical' ? 'Critical' : 'Warning',
        location: incident.location.address,
        lat: incident.location.lat,
        lng: incident.location.lng,
        time: 'Just now',
        reportingOfficer: incident.reportedBy,
        incidentId: newId,
        status: 'Unacknowledged',
        details: incident.description,
      };
      setEmergencyAlerts(prev => [alert, ...prev]);
    }

    addAuditLog(`Incident logged: [${incident.category}] ${incident.title}`, 'Incident Response', 'SUCCESS');
  };

  const acknowledgeAlert = (alertId: string) => {
    if (!can('alerts:acknowledge')) {
      setPermissionError(`Access denied: "${currentUser?.role}" cannot acknowledge alerts.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .acknowledgeAlert(alertId)
        .then(res => {
          setEmergencyAlerts(prev => upsertById(prev, res.alert, true));
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    acknowledgeAlertLocal(alertId);
  };

  const acknowledgeAlertLocal = (alertId: string) => {
    setEmergencyAlerts(prev =>
      prev.map(a => (a.id === alertId ? { ...a, status: 'Acknowledged' } : a))
    );
    addAuditLog(`Alert ${alertId} acknowledged by ${currentUser?.name}`, 'Emergency Alert', 'SUCCESS');
  };

  const escalateAlert = (alertId: string) => {
    if (!can('alerts:escalate')) {
      setPermissionError(`Access denied: "${currentUser?.role}" cannot escalate alerts to District Command.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .escalateAlert(alertId)
        .then(res => {
          setEmergencyAlerts(prev => upsertById(prev, res.alert, true));
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    escalateAlertLocal(alertId);
  };

  const escalateAlertLocal = (alertId: string) => {
    setEmergencyAlerts(prev =>
      prev.map(a => (a.id === alertId ? { ...a, severity: 'Critical' } : a))
    );
    addAuditLog(`Alert ${alertId} escalated to VVIP District Emergency Command`, 'Emergency Alert', 'WARNING');
  };

  const assignResponseTeam = (incidentId: string, teamMembers: string[]) => {
    if (!can('incidents:manage')) {
      setPermissionError(`Access denied: "${currentUser?.role}" cannot dispatch response teams.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .dispatchIncidentTeam(incidentId, { teamMembers })
        .then(res => {
          setIncidents(prev => upsertById(prev, res.incident, true));
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    assignResponseTeamLocal(incidentId, teamMembers);
  };

  const assignResponseTeamLocal = (incidentId: string, teamMembers: string[]) => {
    setIncidents(prev =>
      prev.map(inc => {
        if (inc.id === incidentId) {
          return {
            ...inc,
            status: 'Team Dispatched',
            responseTeam: [...new Set([...inc.responseTeam, ...teamMembers])],
            timeline: [
              ...inc.timeline,
              {
                id: `TL-${Date.now()}`,
                time: 'Just now',
                action: `Response team deployed: ${teamMembers.join(', ')}`,
                actor: currentUser?.name || 'Command Supervisor',
              },
            ],
          };
        }
        return inc;
      })
    );
    addAuditLog(`Emergency response dispatched for incident ${incidentId}`, 'Incident Response', 'SUCCESS');
  };

  const resolveIncident = (incidentId: string, notes?: string) => {
    if (!can('incidents:manage')) {
      setPermissionError(`Access denied: "${currentUser?.role}" cannot resolve incidents.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .resolveIncident(incidentId, { notes })
        .then(res => {
          setIncidents(prev => upsertById(prev, res.incident, true));
          setEmergencyAlerts(prev =>
            prev.map(a => (a.incidentId === incidentId ? { ...a, status: 'Resolved' } : a))
          );
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    resolveIncidentLocal(incidentId, notes);
  };

  const resolveIncidentLocal = (incidentId: string, notes?: string) => {
    setIncidents(prev =>
      prev.map(inc => {
        if (inc.id === incidentId) {
          return {
            ...inc,
            status: 'Resolved',
            timeline: [
              ...inc.timeline,
              {
                id: `TL-${Date.now()}`,
                time: 'Just now',
                action: notes
                  ? `Incident marked Resolved: ${notes}`
                  : 'Incident marked Resolved after on-ground clearance',
                actor: currentUser?.name || 'District Magistrate',
              },
            ],
          };
        }
        return inc;
      })
    );

    setEmergencyAlerts(prev =>
      prev.map(a => (a.incidentId === incidentId ? { ...a, status: 'Resolved' } : a))
    );

    addAuditLog(`Incident ${incidentId} marked Resolved`, 'Incident Response', 'SUCCESS');
  };

  const sendEmergencyBroadcast = (text: string, recipientGroup: ChatMessage['recipientGroup']) => {
    if (!can('communication:send')) {
      setPermissionError(`Access denied: "${currentUser?.role}" cannot transmit command broadcasts.`);
      return;
    }
    if (apiMode === 'live' && getAuthToken()) {
      void commandApi
        .sendBroadcast({
          recipientGroup,
          text,
          isUrgent: true,
        })
        .then(res => {
          setMessages(prev => upsertById(prev, res.message, true));
          setAuditLogs(prev => upsertById(prev, res.auditLog, true));
        })
        .catch(handleApiError);
      return;
    }
    sendEmergencyBroadcastLocal(text, recipientGroup);
  };

  const sendEmergencyBroadcastLocal = (text: string, recipientGroup: ChatMessage['recipientGroup']) => {
    const newMsg: ChatMessage = {
      id: `MSG-${Date.now().toString().slice(-4)}`,
      senderId: currentUser?.id || 'USR-001',
      senderName: currentUser?.name || 'DM Banka',
      senderRole: currentUser?.role || 'District Administrator',
      recipientGroup,
      text,
      timestamp: 'Just now',
      isUrgent: true,
    };
    setMessages(prev => [newMsg, ...prev]);
    addAuditLog(
      `Emergency broadcast transmitted to ${recipientGroup}: "${text.slice(0, 40)}..."`,
      'Communication',
      'SUCCESS'
    );
  };

  const unackAlertsCount = emergencyAlerts.filter(a => a.status === 'Unacknowledged').length;

  return (
    <CommandContext.Provider
      value={{
        users,
        currentUser,
        isAuthenticated,
        authMode,
        permissions,
        can,
        permissionError,
        clearPermissionError,
        realtimeStatus,
        connectedClients,
        login,
        loginWithCredentials,
        requestOtp,
        verifyOtp,
        changePassword,
        logout,
        switchRole,
        apiMode,
        refreshFromBackend,
        activeTab,
        setActiveTab,
        personnel,
        selectedPersonnel,
        setSelectedPersonnel,
        geofences,
        selectedGeofence,
        setSelectedGeofence,
        dutyAssignments,
        selectedDuty,
        setSelectedDuty,
        incidents,
        selectedIncident,
        setSelectedIncident,
        emergencyAlerts,
        videoFeeds,
        events,
        auditLogs,
        messages,
        demoSimulationActive,
        toggleDemoSimulation,
        triggerSimulatedBreach,
        triggerSimulatedIncident,
        resetDemoData,
        addDutyAssignment,
        addGeofence,
        addEvent,
        reportIncident,
        acknowledgeAlert,
        escalateAlert,
        assignResponseTeam,
        resolveIncident,
        sendEmergencyBroadcast,
        currentTime,
        notificationCount: unackAlertsCount,
      }}
    >
      {children}
    </CommandContext.Provider>
  );
};

export const useCommand = () => {
  const context = useContext(CommandContext);
  if (!context) {
    throw new Error('useCommand must be used within a CommandProvider');
  }
  return context;
};
