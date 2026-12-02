import type {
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
} from '@prisma/client';

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapUser(u: User) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    employeeId: u.employeeId,
    phone: u.phone,
    role: u.role,
    designation: u.designation,
    department: u.department,
    badgeNumber: u.badgeNumber,
    avatar: u.avatar,
  };
}

export function mapPersonnel(p: Personnel) {
  return {
    id: p.id,
    name: p.name,
    employeeId: p.employeeId,
    designation: p.designation,
    department: p.department,
    phone: p.phone,
    avatar: p.avatar,
    dutyStatus: p.dutyStatus,
    locationStatus: p.locationStatus,
    assignedZoneId: p.assignedZoneId,
    assignedZoneName: p.assignedZoneName,
    assignedDutyId: p.assignedDutyId,
    assignedDutyTitle: p.assignedDutyTitle,
    currentLocation: {
      lat: p.lat,
      lng: p.lng,
      address: p.address,
    },
    distanceFromAssignedZone: p.distanceFromAssignedZone,
    batteryLevel: p.batteryLevel,
    networkStatus: p.networkStatus,
    lastUpdate: p.lastUpdate,
    assignedEvent: p.assignedEvent,
    ...(p.currentIncidentId ? { currentIncidentId: p.currentIncidentId } : {}),
    bodyCamActive: p.bodyCamActive,
    speedKmH: p.speedKmH,
    headingDeg: p.headingDeg,
  };
}

export function mapGeofence(g: GeofenceZone) {
  return {
    id: g.id,
    name: g.name,
    type: g.type,
    coordinates: safeJsonParse<[number, number][]>(g.coordinatesJson, []),
    center: [g.centerLat, g.centerLng] as [number, number],
    ...(g.radiusMeters !== null ? { radiusMeters: g.radiusMeters } : {}),
    color: g.color,
    status: g.status,
    assignedPersonnelCount: g.assignedPersonnelCount,
    toleranceBufferMeters: g.toleranceBufferMeters,
    activeEvent: g.activeEvent,
    riskLevel: g.riskLevel,
    description: g.description,
  };
}

export function mapDuty(d: DutyAssignment) {
  return {
    id: d.id,
    title: d.title,
    eventName: d.eventName,
    personnelId: d.personnelId,
    personnelName: d.personnelName,
    designation: d.designation,
    zoneId: d.zoneId,
    zoneName: d.zoneName,
    startTime: d.startTime,
    endTime: d.endTime,
    date: d.date,
    status: d.status,
    instructions: d.instructions,
    checkpoints: safeJsonParse(d.checkpointsJson, []),
  };
}

export function mapIncident(inc: Incident) {
  return {
    id: inc.id,
    title: inc.title,
    category: inc.category,
    severity: inc.severity,
    status: inc.status,
    location: {
      lat: inc.lat,
      lng: inc.lng,
      address: inc.address,
    },
    ...(inc.zoneId ? { zoneId: inc.zoneId } : {}),
    ...(inc.zoneName ? { zoneName: inc.zoneName } : {}),
    reportedBy: inc.reportedBy,
    reportedTime: inc.reportedTime,
    ...(inc.assignedOfficerId ? { assignedOfficerId: inc.assignedOfficerId } : {}),
    ...(inc.assignedOfficerName ? { assignedOfficerName: inc.assignedOfficerName } : {}),
    responseTeam: safeJsonParse<string[]>(inc.responseTeamJson, []),
    description: inc.description,
    timeline: safeJsonParse(inc.timelineJson, []),
  };
}

export function mapAlert(a: EmergencyAlert) {
  return {
    id: a.id,
    title: a.title,
    type: a.type,
    severity: a.severity,
    location: a.location,
    lat: a.lat,
    lng: a.lng,
    time: a.time,
    reportingOfficer: a.reportingOfficer,
    ...(a.personnelId ? { personnelId: a.personnelId } : {}),
    ...(a.incidentId ? { incidentId: a.incidentId } : {}),
    status: a.status,
    details: a.details,
  };
}

export function mapVideoFeed(v: VideoFeed) {
  return {
    id: v.id,
    name: v.name,
    location: v.location,
    status: v.status,
    type: v.type,
    ...(v.officerId ? { officerId: v.officerId } : {}),
    ...(v.incidentId ? { incidentId: v.incidentId } : {}),
    bitrate: v.bitrate,
    resolution: v.resolution,
    fps: v.fps,
    ...(v.battery !== null ? { battery: v.battery } : {}),
    lat: v.lat,
    lng: v.lng,
    streamColor: v.streamColor,
  };
}

export function mapEvent(e: SystemEvent) {
  return {
    id: e.id,
    name: e.name,
    date: e.date,
    location: e.location,
    expectedCrowd: e.expectedCrowd,
    deployedPersonnelCount: e.deployedPersonnelCount,
    activeIncidentsCount: e.activeIncidentsCount,
    status: e.status,
    dutyZones: safeJsonParse<string[]>(e.dutyZonesJson, []),
    securityLevel: e.securityLevel,
  };
}

export function mapAuditLog(l: AuditLog) {
  return {
    id: l.id,
    timestamp: l.timestamp,
    user: l.user,
    role: l.role,
    action: l.action,
    module: l.module,
    ipDevice: l.ipDevice,
    status: l.status,
  };
}

export function mapMessage(m: ChatMessage) {
  return {
    id: m.id,
    senderId: m.senderId,
    senderName: m.senderName,
    senderRole: m.senderRole,
    recipientGroup: m.recipientGroup,
    text: m.text,
    timestamp: m.timestamp,
    isUrgent: m.isUrgent,
  };
}
