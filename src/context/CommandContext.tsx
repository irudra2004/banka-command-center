import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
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
  ChatMessage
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
  INITIAL_MESSAGES
} from '../data/mockData';
import { commandApi } from '../services/api';

interface CommandContextType {
  users: User[];
  currentUser: User | null;
  isAuthenticated: boolean;
  login: (userId: string) => void;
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
  const [currentUser, setCurrentUser] = useState<User | null>(INITIAL_USERS[0]);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(true);
  const [apiMode, setApiMode] = useState<'connecting' | 'live' | 'fallback'>('connecting');
  const [activeTab, setActiveTab] = useState<string>('overview');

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

  const refreshFromBackend = useCallback(async () => {
    try {
      const payload = await commandApi.bootstrap();
      setUsers(payload.users);
      setCurrentUser(prev => {
        if (!prev) return payload.users[0] || null;
        return payload.users.find(u => u.id === prev.id) || payload.users[0] || null;
      });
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
    } catch {
      // Backend not reachable (e.g. static GitHub Pages deploy without hosted API) -> keep fallback mock dataset
      setApiMode('fallback');
    }
  }, []);

  // Load initial database state on mount
  useEffect(() => {
    void refreshFromBackend();
  }, [refreshFromBackend]);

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

  const login = (userId: string) => {
    const u = users.find(usr => usr.id === userId) || users[0];
    setCurrentUser(u);
    setIsAuthenticated(true);

    if (apiMode === 'live') {
      void commandApi
        .login({ userId: u.id })
        .then(res => {
          setCurrentUser(res.user);
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => addAuditLog(`User logged in: ${u.name} (${u.role})`, 'Authentication', 'SUCCESS'));
    } else {
      addAuditLog(`User logged in: ${u.name} (${u.role})`, 'Authentication', 'SUCCESS');
    }
  };

  const logout = () => {
    const userToLog = currentUser;
    setIsAuthenticated(false);
    if (userToLog && apiMode === 'live') {
      void commandApi
        .logout({ userName: userToLog.name, userRole: userToLog.role })
        .then(res => {
          if (res.auditLog) setAuditLogs(prev => [res.auditLog!, ...prev]);
        })
        .catch(() => addAuditLog(`User logged out: ${userToLog.name}`, 'Authentication', 'SUCCESS'));
    } else if (userToLog) {
      addAuditLog(`User logged out: ${userToLog.name}`, 'Authentication', 'SUCCESS');
    }
  };

  const switchRole = (roleUser: User) => {
    setCurrentUser(roleUser);
    if (apiMode === 'live') {
      void commandApi
        .switchRole(roleUser.id)
        .then(res => {
          setCurrentUser(res.user);
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => addAuditLog(`Switched active view role to: ${roleUser.role}`, 'Settings', 'SUCCESS'));
    } else {
      addAuditLog(`Switched active view role to: ${roleUser.role}`, 'Settings', 'SUCCESS');
    }
  };

  // Demo Simulation Heartbeat
  useEffect(() => {
    if (!demoSimulationActive) return;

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
  }, [demoSimulationActive]);

  const toggleDemoSimulation = () => {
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
    if (apiMode === 'live') {
      void commandApi
        .simulateBreach()
        .then(res => {
          setPersonnel(prev => prev.map(p => (p.id === res.personnel.id ? res.personnel : p)));
          setEmergencyAlerts(prev => [res.alert, ...prev]);
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => triggerSimulatedBreachLocal());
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
    if (apiMode === 'live') {
      void commandApi
        .simulateIncident()
        .then(res => {
          setIncidents(prev => [res.incident, ...prev]);
          setEmergencyAlerts(prev => [res.alert, ...prev]);
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => triggerSimulatedIncidentLocal());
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
    if (apiMode === 'live') {
      void commandApi
        .resetBaseline()
        .then(() => refreshFromBackend())
        .catch(() => resetDemoDataLocal());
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
    if (apiMode === 'live') {
      void commandApi
        .createDuty({
          ...duty,
          actorName: currentUser?.name,
          actorRole: currentUser?.role,
        })
        .then(res => {
          setDutyAssignments(prev => [res.duty, ...prev]);
          if (res.personnel) {
            setPersonnel(prev => prev.map(p => (p.id === res.personnel!.id ? res.personnel! : p)));
          }
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => addDutyAssignmentLocal(duty));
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
    if (apiMode === 'live') {
      void commandApi
        .createGeofence({
          ...zone,
          actorName: currentUser?.name,
          actorRole: currentUser?.role,
        })
        .then(res => {
          setGeofences(prev => [...prev, res.geofence]);
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => addGeofenceLocal(zone));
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

  const addEvent = (eventData: Omit<SystemEvent, 'id' | 'deployedPersonnelCount' | 'activeIncidentsCount'>) => {
    if (apiMode === 'live') {
      void commandApi
        .createEvent({
          ...eventData,
          actorName: currentUser?.name,
          actorRole: currentUser?.role,
        })
        .then(res => {
          setEvents(prev => [res.event, ...prev]);
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => addEventLocal(eventData));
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
    if (apiMode === 'live') {
      void commandApi
        .reportIncident({
          ...incident,
          actorName: currentUser?.name,
          actorRole: currentUser?.role,
        })
        .then(res => {
          setIncidents(prev => [res.incident, ...prev]);
          if (res.alert) {
            setEmergencyAlerts(prev => [res.alert!, ...prev]);
          }
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => reportIncidentLocal(incident));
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
    if (apiMode === 'live') {
      void commandApi
        .acknowledgeAlert(alertId, {
          actorName: currentUser?.name,
          actorRole: currentUser?.role,
        })
        .then(res => {
          setEmergencyAlerts(prev => prev.map(a => (a.id === alertId ? res.alert : a)));
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => acknowledgeAlertLocal(alertId));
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
    if (apiMode === 'live') {
      void commandApi
        .escalateAlert(alertId, {
          actorName: currentUser?.name,
          actorRole: currentUser?.role,
        })
        .then(res => {
          setEmergencyAlerts(prev => prev.map(a => (a.id === alertId ? res.alert : a)));
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => escalateAlertLocal(alertId));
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
    if (apiMode === 'live') {
      void commandApi
        .dispatchIncidentTeam(incidentId, {
          teamMembers,
          actorName: currentUser?.name,
          actorRole: currentUser?.role,
        })
        .then(res => {
          setIncidents(prev => prev.map(inc => (inc.id === incidentId ? res.incident : inc)));
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => assignResponseTeamLocal(incidentId, teamMembers));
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
    if (apiMode === 'live') {
      void commandApi
        .resolveIncident(incidentId, {
          notes,
          actorName: currentUser?.name,
          actorRole: currentUser?.role,
        })
        .then(res => {
          setIncidents(prev => prev.map(inc => (inc.id === incidentId ? res.incident : inc)));
          setEmergencyAlerts(prev =>
            prev.map(a => (a.incidentId === incidentId ? { ...a, status: 'Resolved' } : a))
          );
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => resolveIncidentLocal(incidentId, notes));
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
    if (apiMode === 'live') {
      void commandApi
        .sendBroadcast({
          senderId: currentUser?.id || 'USR-001',
          senderName: currentUser?.name || 'DM Banka',
          senderRole: currentUser?.role || 'District Administrator',
          recipientGroup,
          text,
          isUrgent: true,
        })
        .then(res => {
          setMessages(prev => [res.message, ...prev]);
          setAuditLogs(prev => [res.auditLog, ...prev]);
        })
        .catch(() => sendEmergencyBroadcastLocal(text, recipientGroup));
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
        login,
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
