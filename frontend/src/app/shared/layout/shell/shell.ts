import { Component, OnDestroy, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NotificationService } from '../../../core/realtime/notification.service';
import { LayoutService } from '../../../core/ui/layout.service';
import { ShortcutsService } from '../../ui/shortcuts/shortcuts.service';
import { BottomNav } from '../bottom-nav/bottom-nav';
import { Sidebar } from '../sidebar/sidebar';
import { Topbar } from '../topbar/topbar';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, Sidebar, Topbar, BottomNav],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell implements OnDestroy {
  private readonly notifications = inject(NotificationService);
  protected readonly layout = inject(LayoutService);

  constructor() {
    this.notifications.connect();
    inject(ShortcutsService).install();
  }

  ngOnDestroy(): void {
    this.notifications.disconnect();
  }
}
