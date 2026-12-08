import { Component, inject, input, signal } from '@angular/core';
import { IonButton, IonIcon, IonSpinner } from '@ionic/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ApiError } from '../../../core/admin/api-error';
import { NotificationsApiService, ShareLink } from '../../../core/admin/notifications-api.service';

/**
 * IMP-91 (D-70): the general link of a SCHEDULED or OPEN process, to send to the voters by WhatsApp (or any app).
 * It carries nothing personal: whoever opens it writes their email and only a person of the roll gets their link.
 */
@Component({
  selector: 'app-share-link-panel',
  imports: [IonButton, IonIcon, IonSpinner, TranslatePipe],
  template: `
    <section class="share" aria-labelledby="share-title">
      <h4 id="share-title">{{ 'admin.process.share.title' | translate }}</h4>
      <p class="help">{{ 'admin.process.share.help' | translate }}</p>
      @if (link(); as l) {
        <p class="url"><a [href]="l.url" target="_blank" rel="noopener">{{ l.url }}</a></p>
        <div class="buttons">
          <ion-button color="success" [href]="whatsApp(l)" target="_blank" rel="noopener">
            <ion-icon slot="start" name="logo-whatsapp" aria-hidden="true"></ion-icon>{{ 'admin.process.share.whatsapp' | translate }}
          </ion-button>
          <ion-button fill="outline" (click)="copy(l)">
            <ion-icon slot="start" name="copy-outline" aria-hidden="true"></ion-icon>{{ 'admin.process.share.copy' | translate }}
          </ion-button>
          @if (canShare) {
            <ion-button fill="outline" (click)="share(l)">
              <ion-icon slot="start" name="share-social-outline" aria-hidden="true"></ion-icon>{{ 'admin.process.share.other' | translate }}
            </ion-button>
          }
        </div>
        <p class="status" role="status">{{ copied() ? ('admin.process.share.copied' | translate) : '' }}</p>
      } @else {
        <ion-button fill="outline" [disabled]="busy()" (click)="load()">
          @if (busy()) { <ion-spinner name="crescent" aria-hidden="true"></ion-spinner> }
          <ion-icon slot="start" name="link-outline" aria-hidden="true"></ion-icon>{{ 'admin.process.share.get' | translate }}
        </ion-button>
        @if (failed()) { <p class="error" role="alert">{{ 'admin.process.share.error' | translate }}</p> }
      }
    </section>
  `,
  styles: `
    .share { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--vv-border-color); }
    h4 { margin: 0 0 4px; font-size: 1rem; }
    .help { margin: 0 0 8px; font-size: 0.875rem; color: var(--ion-color-medium); }
    .url { margin: 0 0 8px; word-break: break-all; font-size: 0.9375rem; }
    .url a { color: var(--ion-color-primary); }
    .buttons { display: flex; flex-wrap: wrap; gap: 8px; }
    ion-button { margin: 0; min-height: 44px; }
    .status { min-height: 1.25rem; margin: 6px 0 0; font-size: 0.875rem; color: var(--ion-color-success); }
    .error { color: var(--ion-color-danger); font-size: 0.875rem; }
  `,
})
export class ShareLinkPanelComponent {
  private readonly api = inject(NotificationsApiService);
  private readonly translate = inject(TranslateService);
  readonly processId = input.required<number>();
  /** Title of the process in the language of the console, for the message. */
  readonly processTitle = input('');
  protected readonly link = signal<ShareLink | null>(null);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);
  protected readonly copied = signal(false);
  protected readonly canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  protected async load(): Promise<void> {
    this.busy.set(true);
    this.failed.set(false);
    try {
      // Right after «Programar», voter-access may not know the process yet (it arrives through the outbox within
      // seconds): a 404 is retried for about 20 s before showing the error (IMP-99).
      for (let attempt = 0; ; attempt++) {
        try {
          this.link.set(await this.api.shareLink(this.processId()));
          break;
        } catch (error) {
          const notYet = error instanceof ApiError && error.status === 404;
          if (!notYet || attempt >= 9) throw error;
          await new Promise((resolve) => setTimeout(resolve, 2_000));
        }
      }
    } catch {
      this.failed.set(true);
    } finally {
      this.busy.set(false);
    }
  }

  protected whatsApp(link: ShareLink): string {
    return 'https://wa.me/?text=' + encodeURIComponent(this.message(link));
  }

  protected async copy(link: ShareLink): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.message(link));
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 4000);
    } catch {
      // Clipboard blocked: the link is on screen and can be selected by hand.
    }
  }

  protected async share(link: ShareLink): Promise<void> {
    try {
      await navigator.share({ title: this.processTitle(), text: this.message(link) });
    } catch {
      // Closed by the person or not allowed: nothing to do.
    }
  }

  private message(link: ShareLink): string {
    // The link goes on its own line, so WhatsApp shows it as a link whatever the language of the text
    return this.translate.instant('admin.process.share.message', { title: this.processTitle() }) + '\n' + link.url;
  }
}
