import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import * as L from 'leaflet';

export interface MapPoint {
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  tone?: 'primary' | 'success' | 'warning';
}

const TONE_COLORS: Record<NonNullable<MapPoint['tone']>, string> = {
  primary: '#1b4a7a',
  success: '#2f9e68',
  warning: '#e89b2e',
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// Villavicencio center — fallback view when there are no points to fit.
const DEFAULT_CENTER: L.LatLngExpression = [4.142, -73.626];

/**
 * Reusable Leaflet map. Renders one teardrop pin per {@link MapPoint} (styled
 * inline to avoid Leaflet's bundler-broken default marker images) and fits the
 * view to all points. Tiles come from OpenStreetMap.
 */
@Component({
  selector: 'app-route-map',
  template: '<div #map class="route-map-canvas"></div>',
  styles: [
    ':host { display: block; height: 100%; }',
    '.route-map-canvas { height: 100%; width: 100%; border-radius: var(--sv-radius-lg); }',
  ],
})
export class RouteMap implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('map', { static: true }) private mapEl!: ElementRef<HTMLDivElement>;
  @Input() points: MapPoint[] = [];
  /** Route mode: numbered pins in the given order joined by a line from {@link origin}. */
  @Input() route = false;
  @Input() origin: { lat: number; lng: number; title: string } | null = null;

  private map?: L.Map;
  private markers?: L.LayerGroup;
  private ready = false;

  ngAfterViewInit(): void {
    this.map = L.map(this.mapEl.nativeElement).setView(DEFAULT_CENTER, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
    }).addTo(this.map);
    this.markers = L.layerGroup().addTo(this.map);
    this.ready = true;
    this.render();
  }

  ngOnChanges(): void {
    if (this.ready) {
      this.render();
    }
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  private render(): void {
    if (!this.map || !this.markers) {
      return;
    }
    this.markers.clearLayers();
    if (!this.points.length) {
      this.map.setView(DEFAULT_CENTER, 13);
      return;
    }

    const coords: L.LatLngTuple[] = [];
    if (this.route) {
      this.renderRoute(coords);
      this.fit(coords);
      return;
    }
    for (const point of this.points) {
      const color = TONE_COLORS[point.tone ?? 'primary'];
      const icon = L.divIcon({
        className: '',
        iconSize: [20, 20],
        iconAnchor: [10, 20],
        popupAnchor: [0, -18],
        html:
          `<span style="display:block;width:18px;height:18px;border-radius:50% 50% 50% 0;` +
          `background:${color};transform:rotate(-45deg);border:2px solid #fff;` +
          `box-shadow:0 1px 4px rgba(0,0,0,.4)"></span>`,
      });
      const popup = `<strong>${point.title}</strong>${point.subtitle ? '<br>' + point.subtitle : ''}`;
      L.marker([point.lat, point.lng], { icon }).bindPopup(popup).addTo(this.markers);
      coords.push([point.lat, point.lng]);
    }

    this.fit(coords);
  }

  private fit(coords: L.LatLngTuple[]): void {
    if (!this.map) return;
    if (coords.length === 1) {
      this.map.setView(coords[0], 15);
    } else if (coords.length > 1) {
      this.map.fitBounds(L.latLngBounds(coords), { padding: [40, 40] });
    }
    // Ensure correct sizing after the container becomes visible.
    setTimeout(() => this.map?.invalidateSize(), 0);
  }

  private renderRoute(coords: L.LatLngTuple[]): void {
    const line: L.LatLngTuple[] = [];
    if (this.origin) {
      const start = L.divIcon({
        className: '',
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        html:
          '<span style="display:grid;place-items:center;width:30px;height:30px;border-radius:50%;' +
          'background:#1d2939;color:#fff;border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45);' +
          'font:700 13px/1 sans-serif">⌂</span>',
      });
      L.marker([this.origin.lat, this.origin.lng], { icon: start, zIndexOffset: 1000 })
        .bindPopup(`<strong>${esc(this.origin.title)}</strong>`)
        .addTo(this.markers!);
      line.push([this.origin.lat, this.origin.lng]);
      coords.push([this.origin.lat, this.origin.lng]);
    }
    this.points.forEach((point, i) => {
      const color = TONE_COLORS[point.tone ?? 'primary'];
      const icon = L.divIcon({
        className: '',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14],
        html:
          `<span style="display:grid;place-items:center;width:28px;height:28px;border-radius:50%;` +
          `background:${color};color:#fff;border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.4);` +
          `font:800 12px/1 sans-serif">${i + 1}</span>`,
      });
      const popup = `<strong>${i + 1}. ${esc(point.title)}</strong>${point.subtitle ? '<br>' + esc(point.subtitle) : ''}`;
      L.marker([point.lat, point.lng], { icon }).bindPopup(popup).addTo(this.markers!);
      line.push([point.lat, point.lng]);
      coords.push([point.lat, point.lng]);
    });
    if (line.length > 1) {
      L.polyline(line, { color: '#1b4a7a', weight: 4, opacity: 0.75, dashArray: '8 6' }).addTo(this.markers!);
    }
  }
}
