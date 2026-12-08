import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonButton, IonButtons, IonContent, IonHeader, IonInput, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '../../core/i18n/language.service';
import { SharedProcess, VoterApiError, VoterApiService } from '../../core/voter/voter-api.service';
import { VoterShareEntryService, maskEmail } from '../../core/voter/voter-share-entry.service';
import { BrandLogoComponent } from '../../shared/brand-logo/brand-logo.component';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { LanguageSwitcherComponent } from '../../shared/language-switcher/language-switcher.component';
import { LocalDatePipe } from '../../shared/pipes/local-date.pipe';
import { LocalizedPipe } from '../../shared/pipes/localized.pipe';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * IMP-91 (D-70): general link of a process (`/votar/p/<shareId>`), shared by WhatsApp or similar. The person writes
 * the email of the roll. While voting is open (IMP-93, D-74) the 6-digit code arrives there and is typed in the voter
 * flow right away (one email); before it opens, the personal link arrives instead. The page answers the same for any
 * email, so it never reveals who is in the roll. Nothing is stored in the browser.
 */
@Component({
  selector: 'app-share-link',
  imports: [
    IonHeader, IonToolbar, IonTitle, IonButtons, IonContent, IonInput, IonButton, IonSpinner, TranslatePipe, LocalDatePipe,
    LocalizedPipe, BrandLogoComponent, LanguageSwitcherComponent, ErrorStateComponent,
  ],
  template: `
    <ion-header>
      <ion-toolbar color="tertiary">
        <ion-title><app-brand-logo /></ion-title>
        <ion-buttons slot="end"><app-language-switcher /></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <main class="voter">
        @if (loading()) {
          <ion-spinner role="status" [attr.aria-label]="'common.loading' | translate" />
        } @else if (notFound()) {
          <app-error-state icon="link-outline" titleKey="voter.share.notFoundTitle" messageKey="voter.share.notFoundText" />
        } @else if (failed()) {
          <app-error-state icon="cloud-offline-outline" titleKey="voter.states.error.title" messageKey="voter.states.error.message" />
        } @else if (process(); as p) {
          <p class="eyebrow">{{ 'voter.share.eyebrow' | translate }}</p>
          <h1 tabindex="-1">{{ p.title | localized: language() : p.defaultLanguage }}</h1>
          <p class="meta">{{ 'voter.share.dates' | translate: { opens: (p.opensAt | localDate: language()), closes: (p.closesAt | localDate: language()) } }}</p>
          @if (p.status === 'SCHEDULED' || p.status === 'OPEN') {
            @if (sent()) {
              <section class="sent" role="status">
                <h2>{{ 'voter.share.sentTitle' | translate }}</h2>
                <p>{{ 'voter.share.sentText' | translate: { email: sent() } }}</p>
                <p class="help">{{ 'voter.share.sentHelp' | translate }}</p>
                <ion-button fill="outline" (click)="sent.set(null)">{{ 'voter.share.again' | translate }}</ion-button>
              </section>
            } @else {
              <p>{{ (byCode() ? 'voter.share.introCode' : 'voter.share.intro') | translate }}</p>
              <form (submit)="$event.preventDefault(); submit()" novalidate>
                <ion-input class="vv-field" type="email" inputmode="email" autocomplete="email" labelPlacement="stacked"
                           [label]="'voter.share.emailLabel' | translate" [value]="email()" [maxlength]="254"
                           (ionInput)="email.set($event.detail.value ?? ''); invalid.set(false)" [class.invalid]="invalid()"
                           [attr.aria-describedby]="invalid() ? 'email-error' : null"
                           [attr.aria-invalid]="invalid() ? 'true' : null"></ion-input>
                @if (invalid()) { <p class="field-error" id="email-error" role="alert">{{ 'voter.share.invalidEmail' | translate }}</p> }
                @if (tooMany()) { <p class="field-error" role="alert">{{ 'voter.share.tooMany' | translate }}</p> }
                <ion-button type="submit" expand="block" color="secondary" [disabled]="busy()">
                  @if (busy()) { <ion-spinner name="crescent" aria-hidden="true"></ion-spinner> }
                  {{ (byCode() ? 'voter.share.sendCode' : 'voter.share.send') | translate }}
                </ion-button>
              </form>
              <p class="help">{{ 'voter.share.privacy' | translate }}</p>
            }
          } @else {
            <p class="closed" role="status">{{ 'voter.share.closed' | translate }}</p>
          }
        }
      </main>
    </ion-content>
  `,
  styles: `
    .voter { max-width: 32rem; margin: 0 auto; }
    .eyebrow { margin: 0.5rem 0 0; color: var(--ion-color-medium); font-weight: 600; font-size: 0.875rem; text-transform: uppercase; letter-spacing: 0.04em; }
    h1 { margin: 4px 0; }
    .meta { color: var(--ion-color-medium); margin: 0 0 1rem; }
    form { display: grid; gap: 12px; margin: 1rem 0; }
    ion-button { margin: 0; min-height: 48px; }
    .help { font-size: 0.875rem; color: var(--ion-color-medium); }
    .field-error { margin: 0; color: var(--ion-color-danger); }
    .sent { background: #e6f4ee; border-radius: var(--vv-radius-card); padding: 16px; margin-top: 1rem; }
    .sent h2 { margin: 0 0 8px; font-size: 1.125rem; }
    .closed { font-weight: 600; }
  `,
})
export class ShareLinkPage {
  readonly shareId = input.required<string>();

  private readonly api = inject(VoterApiService);
  private readonly router = inject(Router);
  private readonly entries = inject(VoterShareEntryService);
  protected readonly language = inject(LanguageService).current;
  protected readonly process = signal<SharedProcess | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly failed = signal(false);
  protected readonly email = signal('');
  protected readonly invalid = signal(false);
  protected readonly tooMany = signal(false);
  protected readonly busy = signal(false);
  /** Email the request was made for, shown back to the person; null while the form is shown. */
  protected readonly sent = signal<string | null>(null);
  /** IMP-93: while open and with the email code, the code arrives directly (no personal link in between). */
  protected readonly byCode = computed(() => {
    const p = this.process();
    return p !== null && p.status === 'OPEN' && p.authentication === 'EMAIL_CODE' && Date.parse(p.closesAt) > Date.now();
  });

  async ionViewWillEnter(): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    this.failed.set(false);
    try {
      this.process.set(await this.api.sharedProcess(this.shareId()));
    } catch (error) {
      if (error instanceof VoterApiError && (error.status === 404 || error.status === 400)) this.notFound.set(true);
      else this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected async submit(): Promise<void> {
    const email = this.email().trim();
    this.tooMany.set(false);
    if (!EMAIL.test(email)) {
      this.invalid.set(true);
      return;
    }
    this.busy.set(true);
    try {
      if (this.byCode()) {
        await this.requestCode(email);
        return;
      }
      await this.api.requestLink(this.shareId(), email);
      this.sent.set(email);
      this.email.set('');
    } catch (error) {
      if (error instanceof VoterApiError && error.status === 429) this.tooMany.set(true);
      else if (error instanceof VoterApiError && error.status === 400) this.invalid.set(true);
      else if (error instanceof VoterApiError && error.status === 422) await this.ionViewWillEnter();
      else this.failed.set(true);
    } finally {
      this.busy.set(false);
    }
  }

  /** IMP-93: asks for the code and goes on to the code step of the voter flow, keeping the URL of the general link. */
  private async requestCode(email: string): Promise<void> {
    const p = this.process()!;
    const requested = await this.api.requestShareCode(this.shareId(), email);
    this.entries.put({
      shareId: this.shareId(),
      email,
      process: {
        processId: p.processId, title: p.title, status: p.status, opensAt: p.opensAt, closesAt: p.closesAt,
        defaultLanguage: p.defaultLanguage, authentication: p.authentication,
      },
      sent: { maskedEmail: maskEmail(email), ...requested },
    });
    this.email.set('');
    await this.router.navigate(['/votar/p', this.shareId(), 'acceso'], { skipLocationChange: true });
  }
}
