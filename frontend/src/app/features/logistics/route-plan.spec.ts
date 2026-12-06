import { googleMapsLegs, haversineKm, planRoute, routeKm } from './route-plan';

describe('route-plan', () => {
  const origin = { lat: 0, lng: 0 };

  it('measures roughly 111 km per degree of latitude', () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111.2, 0);
  });

  it('visits stops along a line in order regardless of input order', () => {
    const stops = [{ lat: 0.03, lng: 0 }, { lat: 0.01, lng: 0 }, { lat: 0.04, lng: 0 }, { lat: 0.02, lng: 0 }];
    expect(planRoute(origin, stops)).toEqual([1, 3, 0, 2]);
  });

  it('never makes the route longer than the order it was given', () => {
    const stops = Array.from({ length: 12 }, (_, i) => ({ lat: Math.sin(i * 7) * 0.05, lng: Math.cos(i * 3) * 0.05 }));
    const planned = planRoute(origin, stops).map((i) => stops[i]);
    expect(routeKm(origin, planned)).toBeLessThanOrEqual(routeKm(origin, stops) + 1e-9);
    expect(new Set(planRoute(origin, stops)).size).toBe(12);
  });

  it('splits long routes into Google Maps legs of 10 stops', () => {
    const stops = Array.from({ length: 13 }, (_, i) => ({ lat: i, lng: i }));
    const legs = googleMapsLegs(origin, stops);
    expect(legs.length).toBe(2);
    expect(legs[1]).toContain('origin=9,9');
    expect(legs[1]).toContain('destination=12,12');
  });
});
