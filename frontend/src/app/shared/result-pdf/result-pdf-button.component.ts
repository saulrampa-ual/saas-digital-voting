import { Component, input, signal } from '@angular/core';
import { IonButton, IonIcon, IonSpinner } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * IMP-89: «Descargar resultado (PDF)» for the voter and the public link. The file is the minutes of the ballot box
 * (D-40), the same the administrator downloads: result, hashes and how to check them, with no personal data.
 */
@Component({
  selector: 'app-result-pdf-button',
  imports: [IonButton, IonIcon, IonSpinner, TranslatePipe],
  template: `
    <ion-button expand="block" fill="outline" [disabled]="busy()" (click)="download()">
      @if (busy()) { <ion-spinner name="crescent" aria-hidden="true"></ion-spinner> }
      <ion-icon slot="start" name="download-outline" aria-hidden="true"></ion-icon>{{ 'publicResults.pdf' | translate }}
    </ion-button>
    @if (failed()) { <p class="error" role="alert">{{ 'publicResults.pdfError' | translate }}</p> }
  `,
  styles: `
    :host { display: block; margin-top: 1rem; }
    ion-button { margin: 0; --min-height: 48px; }
    .error { color: var(--ion-color-danger); font-size: 0.875rem; }
  `,
})
export class ResultPdfButtonComponent {
  /** Asks the ballot box for the PDF (with the token or the public link of the page). */
  readonly load = input.required<() => Promise<Blob>>();
  readonly fileName = input.required<string>();
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);

  protected async download(): Promise<void> {
    this.busy.set(true);
    this.failed.set(false);
    try {
      const url = URL.createObjectURL(await this.load()());
      const link = document.createElement('a');
      link.href = url;
      link.download = this.fileName();
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      this.failed.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}
