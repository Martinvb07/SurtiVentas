/** Planning the order of a delivery route: nearest stop first, then 2-opt to untangle crossings. */

export interface LatLng {
  lat: number;
  lng: number;
}

/** Bodega SurtiVentas (Villavicencio). The route starts here when the phone doesn't share its location. */
export const DEPOT: LatLng = { lat: 4.142, lng: -73.626 };

/** Straight-line distance in km. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/** Length of origin → stops in this order (open route, no return). */
export function routeKm(origin: LatLng, stops: LatLng[]): number {
  let km = 0;
  let prev = origin;
  for (const s of stops) {
    km += haversineKm(prev, s);
    prev = s;
  }
  return km;
}

/** Indexes of {@code stops} in the order to visit them from {@code origin}. */
export function planRoute(origin: LatLng, stops: LatLng[]): number[] {
  const n = stops.length;
  if (n < 2) return stops.map((_, i) => i);

  // Nearest neighbour.
  const left = new Set(stops.map((_, i) => i));
  const order: number[] = [];
  let at = origin;
  while (left.size) {
    let best = -1;
    let bestKm = Infinity;
    for (const i of left) {
      const km = haversineKm(at, stops[i]);
      if (km < bestKm) {
        bestKm = km;
        best = i;
      }
    }
    order.push(best);
    left.delete(best);
    at = stops[best];
  }

  // 2-opt: reverse any stretch that makes the route shorter, until nothing improves.
  const pt = (k: number) => (k < 0 ? origin : stops[order[k]]);
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 50) {
    improved = false;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = pt(i - 1);
        const b = pt(i);
        const c = pt(j);
        const d = j + 1 < n ? pt(j + 1) : null;
        const before = haversineKm(a, b) + (d ? haversineKm(c, d) : 0);
        const after = haversineKm(a, c) + (d ? haversineKm(b, d) : 0);
        if (after + 1e-9 < before) {
          order.splice(i, j - i + 1, ...order.slice(i, j + 1).reverse());
          improved = true;
        }
      }
    }
  }
  return order;
}

/** Rough driving time in minutes: city speed plus a stop to hand over each order. */
export function etaMinutes(km: number, stops: number): number {
  const ROAD_FACTOR = 1.35; // streets aren't straight lines
  const SPEED_KMH = 22;
  const MIN_PER_STOP = 8;
  return Math.round(((km * ROAD_FACTOR) / SPEED_KMH) * 60 + stops * MIN_PER_STOP);
}

/**
 * Google Maps directions through the stops. Maps takes up to 9 waypoints per link,
 * so long routes are split into legs, each one starting where the previous ended.
 */
export function googleMapsLegs(origin: LatLng | null, stops: LatLng[]): string[] {
  const legs: string[] = [];
  const fmt = (p: LatLng) => `${p.lat},${p.lng}`;
  let from: LatLng | null = origin;
  for (let i = 0; i < stops.length; i += 10) {
    const chunk = stops.slice(i, i + 10);
    const dest = chunk[chunk.length - 1];
    const waypoints = chunk.slice(0, -1);
    let url = `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${fmt(dest)}`;
    if (from) url += `&origin=${fmt(from)}`;
    if (waypoints.length) url += `&waypoints=${encodeURIComponent(waypoints.map(fmt).join('|'))}`;
    legs.push(url);
    from = dest;
  }
  return legs;
}

export function wazeUrl(p: LatLng): string {
  return `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;
}

export function googleMapsUrl(p: LatLng): string {
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${p.lat},${p.lng}`;
}
