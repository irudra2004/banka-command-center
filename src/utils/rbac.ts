import { UserRole } from '../types';

export type Permission =
  | 'dashboard:view'
  | 'map:view'
  | 'personnel:view'
  | 'personnel:update_location'
  | 'duties:view'
  | 'duties:write'
  | 'geofences:view'
  | 'geofences:write'
  | 'incidents:view'
  | 'incidents:create'
  | 'incidents:manage'
  | 'alerts:view'
  | 'alerts:acknowledge'
  | 'alerts:escalate'
  | 'video:view'
  | 'analytics:view'
  | 'events:view'
  | 'events:write'
  | 'events:delete'
  | 'communication:view'
  | 'communication:send'
  | 'audit:view'
  | 'settings:manage'
  | 'demo:simulate';

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  'District Administrator': [
    'dashboard:view',
    'map:view',
    'personnel:view',
    'personnel:update_location',
    'duties:view',
    'duties:write',
    'geofences:view',
    'geofences:write',
    'incidents:view',
    'incidents:create',
    'incidents:manage',
    'alerts:view',
    'alerts:acknowledge',
    'alerts:escalate',
    'video:view',
    'analytics:view',
    'events:view',
    'events:write',
    'events:delete',
    'communication:view',
    'communication:send',
    'audit:view',
    'settings:manage',
    'demo:simulate',
  ],
  'Supervisory Officer': [
    'dashboard:view',
    'map:view',
    'personnel:view',
    'personnel:update_location',
    'duties:view',
    'duties:write',
    'geofences:view',
    'geofences:write',
    'incidents:view',
    'incidents:create',
    'incidents:manage',
    'alerts:view',
    'alerts:acknowledge',
    'alerts:escalate',
    'video:view',
    'analytics:view',
    'events:view',
    'events:write',
    'communication:view',
    'communication:send',
    'demo:simulate',
  ],
  'Monitoring Officer': [
    'dashboard:view',
    'map:view',
    'personnel:view',
    'duties:view',
    'geofences:view',
    'incidents:view',
    'incidents:create',
    'alerts:view',
    'alerts:acknowledge',
    'video:view',
    'analytics:view',
    'events:view',
    'communication:view',
    'communication:send',
    'demo:simulate',
  ],
  'Field Officer': [
    'dashboard:view',
    'map:view',
    'personnel:update_location',
    'duties:view',
    'incidents:view',
    'incidents:create',
    'alerts:view',
    'events:view',
    'communication:view',
    'communication:send',
  ],
  'Technical Administrator': [
    'dashboard:view',
    'personnel:view',
    'video:view',
    'analytics:view',
    'audit:view',
    'settings:manage',
    'demo:simulate',
  ],
};

export const TAB_PERMISSIONS: Record<string, Permission> = {
  overview: 'dashboard:view',
  'live-map': 'map:view',
  personnel: 'personnel:view',
  'duty-assignments': 'duties:view',
  geofencing: 'geofences:view',
  incidents: 'incidents:view',
  'emergency-alerts': 'alerts:view',
  'video-monitoring': 'video:view',
  analytics: 'analytics:view',
  events: 'events:view',
  communication: 'communication:view',
  'audit-logs': 'audit:view',
  settings: 'settings:manage',
};

export function hasPermission(role: UserRole | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canAccessTab(role: UserRole | undefined | null, tabId: string): boolean {
  const required = TAB_PERMISSIONS[tabId];
  if (!required) return true;
  return hasPermission(role, required);
}
