import { Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButtons, IonContent, IonHeader, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiError } from '../../core/admin/api-error';
import { LanguageService } from '../../core/i18n/language.service';
import { PublicResultsService } from '../../core/results/public-results.service';
import { verifyResult } from '../../core/results/result-verifier';
import { Result } from '../../core/results/results.model';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { LanguageSwitcherComponent } from '../../shared/language-switcher/language-switcher.component';
import { BrandLogoComponent } from '../../shared/brand-logo/brand-logo.component';
import { LocalDatePipe } from '../../shared/pipes/local-date.pipe';
import { LocalizedPipe } from '../../shared/pipes/localized.pipe';
import { ResultPdfButtonComponent } from '../../shared/result-pdf/result-pdf-button.component';
import { ResultSummaryComponent } from '../../shared/result-summary/result-summary.component';
import { VerificationState } from '../../shared/result-verification/result-verification.component';

/**
 * V8 (RF-13, RF-15): result through the public link of a `PUBLIC_LINK` process (D-16), once tallied. No account and
 * no token: the random link is the only key. The browser recomputes the result from the published votes (D-37).
 * The same summary is shown to the people of the roll through their personal link (D-41).
 */
@Component({
  selector: 'app-public-results',
  imports: [
    IonHeader, IonToolbar, IonTitle, BrandLogoComponent, IonButtons, IonContent, IonSpinner, RouterLink, TranslatePipe, LocalDatePipe,
    LocalizedPipe, LanguageSwitcherComponent, ErrorStateComponent, ResultSummaryComponent, ResultPdfButtonComponent,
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
          <app-error-state icon="link-outline" titleKey="publicResults.notFoundTitle" messageKey="publicResults.notFoundText" />
        } @else if (failed()) {
          <app-error-state icon="cloud-offline-outline" titleKey="publicResults.errorTitle" messageKey="common.loadError" />
        } @else if (result(); as r) {
          <p class="eyebrow">{{ 'publicResults.eyebrow' | translate }}</p>
          <h1 tabindex="-1">{{ r.question | localized: language() }}</h1>
          <p class="meta">{{ 'publicResults.published' | translate: { date: (r.talliedAt | localDate: language()) } }}</p>
          <app-result-summary [result]="r" [language]="language()" [verification]="verification()" />
          <app-result-pdf-button [load]="minutesLoader" [fileName]="('publicResults.pdfFile' | translate) + '-' + r.processId + '.pdf'" />
          <p class="receipt"><a [routerLink]="['/recibo', r.processId]">{{ 'publicResults.checkReceipt' | translate }}</a></p>
        }
      </main>
    </ion-content>
  `,
  styles: `
    .voter { max-width: 40rem; margin: 0 auto; }
    .eyebrow { margin: 0.5rem 0 0; color: var(--ion-color-medium); font-weight: 600; font-size: 0.875rem; text-transform: uppercase; letter-spacing: 0.04em; }
    h1 { margin: 4px 0; }
    .meta { color: var(--ion-color-medium); margin: 0 0 1rem; }
    .receipt { margin-top: 1.25rem; }
    .receipt a { display: inline-block; min-height: 44px; line-height: 44px; color: var(--ion-color-primary); font-weight: 600; }
  `,
})
export class PublicResultsPage {
  readonly publicId = input.required<string>();

  private readonly api = inject(PublicResultsService);
  protected readonly language = inject(LanguageService).current;
  protected readonly result = signal<Result | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly failed = signal(false);
  protected readonly verification = signal<VerificationState>('checking');
  /** IMP-89: minutes of the ballot box in PDF through the same public link. */
  protected readonly minutesLoader = () => this.api.minutes(this.publicId(), this.language());

  async ionViewWillEnter(): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    this.failed.set(false);
    try {
      const result = await this.api.result(this.publicId());
      this.result.set(result);
      void this.verify(result);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 400)) this.notFound.set(true);
      else this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  private async verify(result: Result): Promise<void> {
    try {
      const verification = await verifyResult(await this.api.countedVotes(this.publicId()), result);
      this.verification.set(verification.matches ? 'ok' : 'mismatch');
    } catch {
      this.verification.set('error');
    }
  }
}
