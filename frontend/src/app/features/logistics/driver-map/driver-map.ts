import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/auth/models/role.enum';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';
import { GeoService } from '../geo.service';
import { DeliveryPoint } from '../models/geo.model';
import { MapPoint, RouteMap } from '../route-map/route-map';
import {
  DEPOT,
  LatLng,
  etaMinutes,
  googleMapsLegs,
  googleMapsUrl,
  haversineKm,
  planRoute,
  routeKm,
  wazeUrl,
} from '../route-plan';
import { UsersService } from '../users.service';

type Mode = 'optimal' | 'manual';

const toLatLng = (d: DeliveryPoint): LatLng => ({ lat: d.latitude, lng: d.longitude });

/**
 * The driver's route of the day: stops in the shortest order (or their own),
 * numbered on the map, with one tap to navigate in Google Maps or Waze.
 */
@Component({
  selector: 'app-driver-map',
  imports: [
    CurrencyPipe,
    DecimalPipe,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    MatTooltipModule,
    RouteMap,
  ],
  templateUrl: './driver-map.html',
  styleUrl: './driver-map.scss',
})
export class DriverMap {
  private readonly geo = inject(GeoService);
  private readonly users = inject(UsersService);
  private readonly auth = inject(AuthService);

  protected readonly isAdmin = computed(() => this.auth.currentUser()?.role === Role.ADMINISTRADOR);
  protected readonly drivers = signal<{ id: number; fullName: string }[]>([]);
  protected readonly driverId = signal<number | null>(null);

  protected readonly deliveries = signal<DeliveryPoint[]>([]);
  protected readonly loading = signal(true);
  protected readonly locating = signal(false);
  protected readonly here = signal<LatLng | null>(null);
  protected readonly mode = persistedSignal<Mode>('route_mode', 'optimal');
  /** The driver's own order, as order ids. */
  private readonly manual = persistedSignal<number[]>('route_manual', []);

  private readonly origin = computed<LatLng>(() => this.here() ?? DEPOT);

  protected readonly originPoint = computed(() => ({
    ...this.origin(),
    title: this.here() ? 'Tu ubicación' : 'Bodega SurtiVentas',
  }));

  private readonly optimal = computed(() => {
    const list = this.deliveries();
    return planRoute(this.origin(), list.map(toLatLng)).map((i) => list[i]);
  });

  protected readonly ordered = computed<DeliveryPoint[]>(() => {
    if (this.mode() === 'optimal') return this.optimal();
    const list = this.deliveries();
    const pos = new Map(this.manual().map((id, i) => [id, i]));
    // Stops not placed yet keep their optimal position after the ones the driver ordered.
    const fallback = new Map(this.optimal().map((d, i) => [d.orderId, 1000 + i]));
    return [...list].sort(
      (a, b) => (pos.get(a.orderId) ?? fallback.get(a.orderId)!) - (pos.get(b.orderId) ?? fallback.get(b.orderId)!),
    );
  });

  protected readonly points = computed<MapPoint[]>(() =>
    this.ordered().map((d, i) => ({
      lat: d.latitude,
      lng: d.longitude,
      title: d.customerName,
      subtitle: `${d.orderNumber} · ${d.address}`,
      tone: i === 0 ? 'warning' : 'primary',
    })),
  );

  protected readonly legKm = computed(() => {
    let prev = this.origin();
    return this.ordered().map((d) => {
      const km = haversineKm(prev, toLatLng(d));
      prev = toLatLng(d);
      return km;
    });
  });

  protected readonly km = computed(() => routeKm(this.origin(), this.ordered().map(toLatLng)));
  /** Versus visiting the stops in the order they were assigned. */
  protected readonly saved = computed(() => routeKm(this.origin(), this.deliveries().map(toLatLng)) - this.km());

  protected readonly etaLabel = computed(() => {
    const min = etaMinutes(this.km(), this.ordered().length);
    return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
  });

  protected readonly legs = computed(() => googleMapsLegs(this.here(), this.ordered().map(toLatLng)));

  constructor() {
    if (this.isAdmin()) {
      this.users.searchByRole('CONDUCTOR').subscribe((drivers) => {
        this.drivers.set(drivers);
        if (drivers.length && this.driverId() == null) this.driverId.set(drivers[0].id);
      });
    }
    effect(() => {
      const driver = this.isAdmin() ? this.driverId() : null;
      if (this.isAdmin() && driver == null) return;
      this.loading.set(true);
      this.geo.deliveries(driver ?? undefined).subscribe({
        next: (deliveries) => {
          this.deliveries.set(deliveries);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
    });
  }

  protected selectDriver(id: number): void {
    this.driverId.set(id);
  }

  protected setMode(mode: Mode): void {
    if (mode === 'manual' && this.mode() === 'optimal') {
      this.manual.set(this.optimal().map((d) => d.orderId));
    }
    this.mode.set(mode);
  }

  protected move(index: number, delta: number): void {
    const ids = this.ordered().map((d) => d.orderId);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    this.manual.set(ids);
  }

  protected locate(): void {
    if (!navigator.geolocation) return;
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.here.set({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        this.locating.set(false);
      },
      () => this.locating.set(false),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  protected maps(d: DeliveryPoint): string {
    return googleMapsUrl(toLatLng(d));
  }

  protected waze(d: DeliveryPoint): string {
    return wazeUrl(toLatLng(d));
  }
}
