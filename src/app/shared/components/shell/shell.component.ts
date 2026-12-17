import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent } from '../topbar/topbar.component';
import { ChatReportStore } from '../../../core/services/chat-report-store.service';
import { EquipmentIssueStore } from '../../../core/services/equipment-issue-store.service';
import { HelpRequestStore } from '../../../core/services/help-request-store.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, MatSidenavModule, SidebarComponent, TopbarComponent],
  template: `
    <mat-sidenav-container class="h-screen">
      <!-- The ! matters: Material's own width rule (auto in this theme) loads after Tailwind, and an auto-width
           sidebar grows when a badge appears and covers the page. 18rem fits the badged labels. -->
      <mat-sidenav #sidenav mode="side" [opened]="sidenavOpen" class="!w-72" fixedInViewport>
        <app-sidebar [helpBadge]="helpRequests.needsStaffCount()" [chatReportsBadge]="chatReports.openMessages()" />
      </mat-sidenav>

      <!-- !flex: Material's display: block wins over a plain flex, and then <main> has no height of its own:
           every page grew to its full length, and the Floor Map's map with it (Fit centred the floor off screen). -->
      <mat-sidenav-content class="!flex flex-col h-full !bg-admin-canvas">
        <app-topbar (menuToggle)="sidenav.toggle()" />
        <main class="flex-1 overflow-auto">
          <router-outlet />
        </main>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `
})
export class ShellComponent implements OnInit, OnDestroy {
  /** Watches for members calling staff on every page of the signed-in dashboard. */
  readonly helpRequests = inject(HelpRequestStore);
  /** Watches for new equipment issue reports on every page of the signed-in dashboard. */
  readonly equipmentIssues = inject(EquipmentIssueStore);
  /** Keeps the reported chat messages badge current on every page. */
  readonly chatReports = inject(ChatReportStore);

  sidenavOpen = true;

  ngOnInit(): void {
    this.helpRequests.start();
    this.equipmentIssues.start();
    this.chatReports.start();
  }

  ngOnDestroy(): void {
    this.helpRequests.stop();
    this.equipmentIssues.stop();
    this.chatReports.stop();
  }
}
