import { Component, inject, input, output, signal } from '@angular/core';
import { IonButton, IonIcon, IonSpinner, IonTextarea } from '@ionic/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Census, CensusApiService, ListEntry } from '../../../core/admin/census-api.service';

/** Most people in one list; a bigger census goes through the Censuses screen (CSV or Excel). */
export const LIST_MAX = 500;
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

export interface ListLineError {
  line: number;
  key: 'email' | 'name' | 'repeated' | 'format' | 'invalid' | 'tooMany';
}

/**
 * Splits the text into people: one per non-empty line, «email, name» (a «;» also separates). The line number counts
 * every line of the text, so it matches what the person sees.
 */
export function parseList(text: string): { entries: ListEntry[]; lines: number[]; errors: ListLineError[] } {
  const entries: ListEntry[] = [];
  const lines: number[] = [];
  const errors: ListLineError[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    if (!raw.trim()) return;
    const cut = raw.search(/[,;]/);
    if (cut < 0) { errors.push({ line, key: 'format' }); return; }
    const email = raw.slice(0, cut).trim().toLowerCase();
    const fullName = raw.slice(cut + 1).trim();
    if (!EMAIL.test(email) || email.length > 100) { errors.push({ line, key: 'email' }); return; }
    if (!fullName || fullName.length > 60) { errors.push({ line, key: 'name' }); return; }
    if (seen.has(email)) { errors.push({ line, key: 'repeated' }); return; }
    seen.add(email);
    entries.push({ email, fullName });
    lines.push(line);
  });
  return { entries, lines, errors };
}

/**
 * IMP-87 (tutor meeting 04/12/2026): step «Censo» of the wizard, write the people instead of choosing a loaded census.
 * «Crear el censo» stores it at once (all or nothing) and hands it to the wizard, which selects it.
 */
@Component({
  selector: 'app-census-list',
  imports: [IonButton, IonIcon, IonSpinner, IonTextarea, TranslatePipe],
  template: `
    @if (!open()) {
      <ion-button fill="outline" (click)="open.set(true)">
        <ion-icon slot="start" name="create-outline" aria-hidden="true"></ion-icon>{{ 'admin.processForm.list.open' | translate }}
      </ion-button>
    } @else {
      <section class="list" aria-labelledby="list-title">
        <h3 id="list-title">{{ 'admin.processForm.list.title' | translate }}</h3>
        <p class="help" id="list-help">{{ 'admin.processForm.list.help' | translate: { max: max } }}</p>
        <ion-textarea class="vv-field" [rows]="6" [autoGrow]="true" labelPlacement="stacked"
                      [label]="'admin.processForm.list.label' | translate" placeholder="ana.garcia@ejemplo.es, Ana García"
                      aria-describedby="list-help" [value]="text()" (ionInput)="text.set($event.detail.value ?? ''); errors.set([])"></ion-textarea>
        @if (errors().length) {
          <div class="errors" role="alert">
            <p>{{ 'admin.processForm.list.fix' | translate }}</p>
            <ul>
              @for (e of errors(); track e.line) {
                <li>{{ 'admin.processForm.list.errors.' + e.key | translate: { line: e.line } }}</li>
              }
            </ul>
          </div>
        }
        @if (failed()) { <p class="errors" role="alert">{{ 'admin.processForm.list.saveError' | translate }}</p> }
        <div class="buttons">
          <ion-button color="secondary" [disabled]="busy() || !text().trim()" (click)="create()">
            @if (busy()) { <ion-spinner name="crescent" aria-hidden="true"></ion-spinner> }
            {{ 'admin.processForm.list.create' | translate }}
          </ion-button>
          <ion-button fill="clear" [disabled]="busy()" (click)="open.set(false)">{{ 'admin.processForm.list.cancel' | translate }}</ion-button>
        </div>
      </section>
    }
  `,
  styles: `
    :host { display: block; margin: 12px 0 24px; }
    .list { border: 1px solid var(--vv-border-color); border-radius: var(--vv-radius-control); padding: 16px; }
    h3 { margin: 0 0 4px; font-size: 1.0625rem; }
    .help { margin: 0 0 12px; font-size: 0.875rem; color: var(--ion-color-medium); }
    .errors { color: var(--ion-color-danger); font-size: 0.9375rem; }
    .errors p { margin: 8px 0 4px; font-weight: 600; }
    .errors ul { margin: 0; padding-left: 1.25rem; }
    .buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    ion-button { margin: 0; min-height: 44px; }
  `,
})
export class CensusListComponent {
  private readonly api = inject(CensusApiService);
  private readonly translate = inject(TranslateService);
  /** Title of the process, to name the new census. */
  readonly processTitle = input('');
  readonly created = output<Census>();
  protected readonly max = LIST_MAX;
  protected readonly open = signal(false);
  protected readonly text = signal('');
  protected readonly errors = signal<ListLineError[]>([]);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);

  protected async create(): Promise<void> {
    this.failed.set(false);
    const { entries, lines, errors } = parseList(this.text());
    if (errors.length === 0 && entries.length > LIST_MAX) errors.push({ line: lines[LIST_MAX], key: 'tooMany' });
    this.errors.set(errors);
    if (errors.length || entries.length === 0) return;
    this.busy.set(true);
    try {
      const title = this.processTitle().trim() || this.translate.instant('admin.processForm.list.untitled');
      const name = `${title} · ${this.translate.instant('admin.processForm.list.suffix')}`.slice(0, 100);
      const result = await this.api.createFromList(name, entries);
      if (result.applied && result.census) {
        this.text.set('');
        this.open.set(false);
        this.created.emit(result.census);
        return;
      }
      // The service checks again; its line is the position in the list, mapped back to the line of the text
      const at = (n: number) => lines[n - 1] ?? n;
      this.errors.set([
        ...result.summary.invalidLines.map((i) => ({ line: at(i.line), key: 'invalid' as const })),
        ...result.summary.duplicates.map((d) => ({ line: at(d.line), key: 'repeated' as const })),
      ]);
    } catch {
      this.failed.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}
