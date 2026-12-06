import { Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonCard, IonCardContent, IonIcon, IonText } from '@ionic/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { receiptCheckUrl, receiptPdf } from '../../../core/voter/receipt-pdf';

/**
 * B4: vote recorded and receipt code (RF-10). The code is shown only now: it is not stored anywhere in the
 * browser. «Copiar» answers «Copiado». The receipt proves that the vote is in the ballot box, not what it says.
 * IMP-89: «Descargar comprobante (PDF)» builds a PDF with the code and a QR to the check, in this browser.
 */
@Component({
  selector: 'app-receipt-step',
  imports: [RouterLink, IonButton, IonCard, IonCardContent, IonIcon, IonText, TranslatePipe],
  template: `
    <div class="done">
      <ion-icon name="checkmark-circle-outline" aria-hidden="true"></ion-icon>
      <h1 tabindex="-1">{{ 'voter.receipt.title' | translate }}</h1>
      <p>{{ 'voter.receipt.message' | translate }}</p>
    </div>
    <ion-card>
      <ion-card-content>
        <p class="caption" id="receipt-label">{{ 'voter.receipt.codeLabel' | translate }}</p>
        <p class="code mono" aria-labelledby="receipt-label">{{ receiptCode() }}</p>
        <ion-button expand="block" fill="outline" (click)="copy()">{{ 'voter.receipt.copy' | translate }}</ion-button>
        <p class="copied" aria-live="polite">{{ copied() ? ('voter.receipt.copied' | translate) : '' }}</p>
      </ion-card-content>
    </ion-card>
    <!-- IMP-89: PDF made in this browser (code + QR to the check); it is not emailed -->
    <ion-button expand="block" fill="outline" [disabled]="making()" (click)="download()">
      <ion-icon slot="start" name="download-outline" aria-hidden="true"></ion-icon>{{ 'voter.receipt.pdf' | translate }}
    </ion-button>
    @if (pdfFailed()) { <p class="error" role="alert">{{ 'voter.receipt.pdfError' | translate }}</p> }
    <ion-text color="medium"><p class="help">{{ 'voter.receipt.keep' | translate }}</p></ion-text>
    <ion-button expand="block" color="primary" [routerLink]="['/recibo', processId()]"
                [state]="{ receiptCode: receiptCode() }">
      {{ 'voter.receipt.verify' | translate }}
    </ion-button>
  `,
  styles: `
    .done { text-align: center; }
    .done ion-icon { font-size: 3.5rem; color: var(--ion-color-success); }
    .caption { font-size: 0.875rem; color: var(--ion-color-medium); margin: 0; }
    .code { font-size: 1.3125rem; word-break: break-all; line-height: 1.5; margin: 0.5rem 0 1rem;
      color: var(--ion-text-color); letter-spacing: 0.02em; }
    .copied { min-height: 1.25rem; margin: 0.5rem 0 0; text-align: center; color: var(--ion-color-success); }
    .help { font-size: 0.875rem; }
    ion-button { --min-height: 52px; }
    .error { color: var(--ion-color-danger); font-size: 0.875rem; }
  `,
})
export class ReceiptStepComponent {
  readonly receiptCode = input.required<string>();
  readonly processId = input.required<number>();
  /** Title of the process in the current language, for the PDF. */
  readonly processTitle = input('');
  protected readonly copied = signal(false);
  protected readonly making = signal(false);
  protected readonly pdfFailed = signal(false);
  private readonly translate = inject(TranslateService);

  protected async download(): Promise<void> {
    this.making.set(true);
    this.pdfFailed.set(false);
    try {
      const t = (key: string) => this.translate.instant('voter.receipt.pdfTexts.' + key) as string;
      const blob = await receiptPdf({
        processTitle: this.processTitle(),
        receiptCode: this.receiptCode(),
        checkUrl: receiptCheckUrl(globalThis.location.origin, this.processId(), this.receiptCode()),
        texts: { heading: t('heading'), recorded: t('recorded'), codeLabel: t('codeLabel'), qrLabel: t('qrLabel'),
          proves: t('proves'), keep: t('keep') },
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${this.translate.instant('voter.receipt.pdfFile')}-${this.processId()}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      this.pdfFailed.set(true);
    } finally {
      this.making.set(false);
    }
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.receiptCode());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 3000);
    } catch {
      this.copied.set(false);
    }
  }
}
