export type UserRole =
  | 'District Administrator'
  | 'Supervisory Officer'
  | 'Monitoring Officer'
  | 'Field Officer'
  | 'Technical Administrator';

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

export function hasPermission(role: string, permission: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role as UserRole];
  if (!perms) return false;
  return perms.includes(permission);
}
