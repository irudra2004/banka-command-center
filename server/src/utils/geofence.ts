const EARTH_RADIUS_METERS = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function isPointInPolygon(
  point: [number, number],
  polygon: [number, number][]
): boolean {
  if (polygon.length < 3) return false;
  const [x, y] = point;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }

  return inside;
}

function pointToSegmentDistanceMeters(
  point: [number, number],
  a: [number, number],
  b: [number, number]
): number {
  const refLatRad = toRad((point[0] + a[0] + b[0]) / 3);
  const metersPerDegLat = 111132.92;
  const metersPerDegLng = 111412.84 * Math.cos(refLatRad);

  const px = (point[1] - a[1]) * metersPerDegLng;
  const py = (point[0] - a[0]) * metersPerDegLat;
  const bx = (b[1] - a[1]) * metersPerDegLng;
  const by = (b[0] - a[0]) * metersPerDegLat;

  const lenSq = bx * bx + by * by;
  if (lenSq === 0) {
    return Math.hypot(px, py);
  }

  const t = Math.max(0, Math.min(1, (px * bx + py * by) / lenSq));
  const projX = t * bx;
  const projY = t * by;
  return Math.hypot(px - projX, py - projY);
}

export function evaluateGeofence(params: {
  lat: number;
  lng: number;
  zoneType: string;
  coordinates: [number, number][];
  centerLat: number;
  centerLng: number;
  radiusMeters?: number | null;
  toleranceBufferMeters: number;
}): {
  insideZone: boolean;
  distanceMeters: number;
  breached: boolean;
} {
  const {
    lat,
    lng,
    zoneType,
    coordinates,
    centerLat,
    centerLng,
    radiusMeters,
    toleranceBufferMeters,
  } = params;

  if (zoneType === 'circle' && radiusMeters && radiusMeters > 0) {
    const distFromCenter = haversineMeters(lat, lng, centerLat, centerLng);
    const distanceMeters = Math.max(0, Math.round(distFromCenter - radiusMeters));
    const insideZone = distanceMeters === 0;
    return {
      insideZone,
      distanceMeters,
      breached: distanceMeters > toleranceBufferMeters,
    };
  }

  if (coordinates.length >= 3) {
    if (isPointInPolygon([lat, lng], coordinates)) {
      return { insideZone: true, distanceMeters: 0, breached: false };
    }

    let minDist = Infinity;
    for (let i = 0; i < coordinates.length; i++) {
      const a = coordinates[i];
      const b = coordinates[(i + 1) % coordinates.length];
      const d = pointToSegmentDistanceMeters([lat, lng], a, b);
      if (d < minDist) minDist = d;
    }

    const distanceMeters = Math.round(Number.isFinite(minDist) ? minDist : 0);
    return {
      insideZone: false,
      distanceMeters,
      breached: distanceMeters > toleranceBufferMeters,
    };
  }

  // Fallback to center proximity if polygon vertices missing
  const fallbackDist = Math.round(haversineMeters(lat, lng, centerLat, centerLng));
  return {
    insideZone: fallbackDist <= toleranceBufferMeters,
    distanceMeters: fallbackDist,
    breached: fallbackDist > toleranceBufferMeters,
  };
}
