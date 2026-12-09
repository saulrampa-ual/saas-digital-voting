import { Component, ElementRef, OnInit, computed, effect, inject, input, output, signal } from '@angular/core';
import { IonButton, IonIcon, IonInput, IonSpinner, IonTextarea } from '@ionic/angular';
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

/** IMP-99: what is kept of an unsaved list while the wizard is open (this tab only). */
interface StoredList {
  open: boolean;
  mode: 'rows' | 'paste';
  rows: { email: string; name: string }[];
  text: string;
}

/** IMP-92: one person of the census written in its own row. */
interface Row {
  id: number;
  email: string;
  name: string;
}

/** IMP-92: the rows as the text that {@link parseList} reads, one line per row (line n = row n). */
export function rowsToText(rows: readonly { email: string; name: string }[]): string {
  return rows.map((r) => (r.email.trim() || r.name.trim() ? `${r.email.trim()}, ${r.name.trim()}` : '')).join('\n');
}

/**
 * IMP-87 (tutor meeting 04/12/2026): step «Censo» of the wizard, write the people instead of choosing a loaded census.
 * IMP-92 (D-76): by default one row per person (Correo, Nombre) with «Añadir persona» and a button to remove each row,
 * and the error next to its row; «Pegar una lista» keeps the text box («correo, nombre» per line) for lists copied
 * from a spreadsheet. «Crear el censo» stores it at once (all or nothing) and hands it to the wizard, which selects it.
 */
@Component({
  selector: 'app-census-list',
  imports: [IonButton, IonIcon, IonInput, IonSpinner, IonTextarea, TranslatePipe],
  template: `
    @if (!open()) {
      <ion-button fill="outline" (click)="open.set(true)">
        <ion-icon slot="start" name="create-outline" aria-hidden="true"></ion-icon>{{ 'admin.processForm.list.open' | translate }}
      </ion-button>
    } @else {
      <section class="list" aria-labelledby="list-title">
        <h3 id="list-title">{{ 'admin.processForm.list.title' | translate }}</h3>
        @if (mode() === 'rows') {
          <p class="help" id="list-help">{{ 'admin.processForm.list.rowsHelp' | translate: { max: max } }}</p>
          <div class="rows" role="list" aria-describedby="list-help">
            @for (row of rows(); track row.id; let i = $index) {
              <div class="row" role="listitem" [attr.aria-label]="'admin.processForm.list.person' | translate: { n: i + 1 }">
                <ion-input class="vv-field email" type="email" inputmode="email" autocomplete="off" labelPlacement="stacked"
                           [id]="'census-row-' + row.id" [label]="'admin.processForm.list.email' | translate" [maxlength]="100"
                           placeholder="ana.garcia@ejemplo.es" [value]="row.email" [class.invalid]="rowError(i) && rowError(i) !== 'name'"
                           [attr.aria-describedby]="rowError(i) ? 'census-row-error-' + row.id : null"
                           (ionInput)="setRow(row.id, 'email', $event.detail.value ?? '')"></ion-input>
                <ion-input class="vv-field name" labelPlacement="stacked" autocomplete="off" [maxlength]="60"
                           [label]="'admin.processForm.list.name' | translate" placeholder="Ana García" [value]="row.name"
                           [class.invalid]="rowError(i) === 'name'"
                           [attr.aria-describedby]="rowError(i) ? 'census-row-error-' + row.id : null"
                           (ionInput)="setRow(row.id, 'name', $event.detail.value ?? '')"></ion-input>
                <ion-button class="remove" fill="clear" color="medium" [disabled]="busy() || (rows().length === 1 && !filled(row))"
                            [attr.aria-label]="'admin.processForm.list.remove' | translate: { n: i + 1 }" (click)="removeRow(row.id)">
                  <ion-icon slot="icon-only" name="trash-outline" aria-hidden="true"></ion-icon>
                </ion-button>
                @if (rowError(i); as key) {
                  <p class="row-error" [id]="'census-row-error-' + row.id">{{ 'admin.processForm.list.rowErrors.' + key | translate }}</p>
                }
              </div>
            }
          </div>
          <div class="buttons">
            <ion-button fill="outline" [disabled]="busy() || rows().length >= max" (click)="addRow()">
              <ion-icon slot="start" name="add-outline" aria-hidden="true"></ion-icon>{{ 'admin.processForm.list.add' | translate }}
            </ion-button>
            <ion-button fill="clear" [disabled]="busy()" (click)="toPaste()">{{ 'admin.processForm.list.paste' | translate }}</ion-button>
          </div>
        } @else {
          <p class="help" id="list-help">{{ 'admin.processForm.list.help' | translate: { max: max } }}</p>
          <ion-textarea class="vv-field" [rows]="6" [autoGrow]="true" labelPlacement="stacked"
                        [label]="'admin.processForm.list.label' | translate" placeholder="ana.garcia@ejemplo.es, Ana García"
                        aria-describedby="list-help" [value]="text()" (ionInput)="text.set($event.detail.value ?? ''); errors.set([])"></ion-textarea>
          <ion-button fill="clear" [disabled]="busy()" (click)="toRows()">{{ 'admin.processForm.list.byRows' | translate }}</ion-button>
        }
        @if (errors().length) {
          <div class="errors" role="alert">
            @if (mode() === 'rows') {
              <p>{{ 'admin.processForm.list.fixRows' | translate: { count: errors().length } }}</p>
            } @else {
              <p>{{ 'admin.processForm.list.fix' | translate }}</p>
              <ul>
                @for (e of errors(); track e.line) {
                  <li>{{ 'admin.processForm.list.errors.' + e.key | translate: { line: e.line } }}</li>
                }
              </ul>
            }
          </div>
        }
        @if (failed()) { <p class="errors" role="alert">{{ 'admin.processForm.list.saveError' | translate }}</p> }
        <div class="buttons">
          <ion-button color="secondary" [disabled]="busy() || !hasContent()" (click)="create()">
            @if (busy()) { <ion-spinner name="crescent" aria-hidden="true"></ion-spinner> }
            {{ 'admin.processForm.list.create' | translate }}
          </ion-button>
          <ion-button fill="clear" [disabled]="busy()" (click)="cancel()">{{ 'admin.processForm.list.cancel' | translate }}</ion-button>
        </div>
      </section>
    }
  `,
  styles: `
    :host { display: block; margin: 12px 0 24px; }
    .list { border: 1px solid var(--vv-border-color); border-radius: var(--vv-radius-control); padding: 16px; }
    h3 { margin: 0 0 4px; font-size: 1.0625rem; }
    .help { margin: 0 0 12px; font-size: 0.875rem; color: var(--ion-color-medium); }
    .rows { display: grid; gap: 12px; }
    .row { display: grid; grid-template-columns: 1fr 1fr auto; grid-template-areas: "email name remove" "error error error";
      gap: 8px; align-items: end; }
    .row .email { grid-area: email; }
    .row .name { grid-area: name; }
    .row .remove { grid-area: remove; }
    .row-error { grid-area: error; margin: 0; color: var(--ion-color-danger); font-size: 0.875rem; }
    /* Narrow screens: the email takes the row, the name goes below, the remove button stays on the right. */
    @media (max-width: 575.98px) {
      .row { grid-template-columns: 1fr auto; grid-template-areas: "email remove" "name remove" "error error"; }
    }
    .errors { color: var(--ion-color-danger); font-size: 0.9375rem; }
    .errors p { margin: 8px 0 4px; font-weight: 600; }
    .errors ul { margin: 0; padding-left: 1.25rem; }
    .buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    ion-button { margin: 0; min-height: 44px; }
  `,
})
export class CensusListComponent implements OnInit {
  private readonly api = inject(CensusApiService);
  private readonly translate = inject(TranslateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Title of the process, to name the new census. */
  readonly processTitle = input('');
  /**
   * IMP-99: key under which the unsaved list is kept in `sessionStorage`, so changing step, an error that sends the
   * wizard back to another step or a reload do not lose it. Only for this tab; removed when the census is created, on
   * «Cancelar» and on logout. Null: nothing is kept.
   */
  readonly storageKey = input<string | null>(null);
  readonly created = output<Census>();
  protected readonly max = LIST_MAX;
  protected readonly open = signal(false);
  /** IMP-92: rows by default; «Pegar una lista» for the text box. */
  protected readonly mode = signal<'rows' | 'paste'>('rows');
  private nextId = 1;
  protected readonly rows = signal<Row[]>([this.emptyRow()]);
  protected readonly text = signal('');
  protected readonly errors = signal<ListLineError[]>([]);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);
  protected readonly hasContent = computed(() =>
    this.mode() === 'rows' ? this.rows().some((r) => this.filled(r)) : this.text().trim().length > 0);

  constructor() {
    effect(() => {
      const key = this.storageKey();
      const state: StoredList = { open: this.open(), mode: this.mode(), text: this.text(),
        rows: this.rows().map(({ email, name }) => ({ email, name })) };
      if (!key || !this.restored) return;
      try {
        if (this.hasContent()) sessionStorage.setItem(key, JSON.stringify(state));
        else sessionStorage.removeItem(key);
      } catch {
        // Storage unavailable: the list is only kept while the step is on screen.
      }
    });
  }

  /** Set once the stored list (if any) has been read, so the effect never overwrites it with the empty start. */
  private restored = false;

  ngOnInit(): void {
    const key = this.storageKey();
    try {
      const raw = key ? sessionStorage.getItem(key) : null;
      if (raw) {
        const stored = JSON.parse(raw) as StoredList;
        const rows = (stored.rows ?? []).slice(0, LIST_MAX).map((r) => ({ ...this.emptyRow(), email: String(r.email ?? ''),
          name: String(r.name ?? '') }));
        this.rows.set(rows.length ? rows : [this.emptyRow()]);
        this.text.set(String(stored.text ?? ''));
        this.mode.set(stored.mode === 'paste' ? 'paste' : 'rows');
        this.open.set(!!stored.open || rows.some((r) => this.filled(r)) || !!stored.text);
      }
    } catch {
      // Unreadable: start empty.
    }
    this.restored = true;
  }

  /** IMP-99: there are people written that are not a census yet («Siguiente» creates it first). */
  pending(): boolean {
    return this.open() && this.hasContent();
  }

  /** «Cancelar»: closes the list and forgets what was written. */
  protected cancel(): void {
    this.open.set(false);
    this.rows.set([this.emptyRow()]);
    this.text.set('');
    this.errors.set([]);
  }

  protected filled(row: Row): boolean {
    return !!(row.email.trim() || row.name.trim());
  }

  /** The error of row i (0-based): line i + 1 of the text built from the rows. */
  protected rowError(i: number): ListLineError['key'] | null {
    return this.errors().find((e) => e.line === i + 1)?.key ?? null;
  }

  protected setRow(id: number, field: 'email' | 'name', value: string): void {
    this.rows.update((rows) => rows.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
    this.errors.set([]);
  }

  /** «Añadir persona»: a new empty row, with the focus on its email (WCAG 2.4.3). */
  protected addRow(): void {
    const row = this.emptyRow();
    this.rows.update((rows) => [...rows, row]);
    this.errors.set([]);
    this.focusRow(row.id);
  }

  /** Removes a row; the last one is emptied instead, so there is always a row to write in. */
  protected removeRow(id: number): void {
    const rows = this.rows();
    const index = rows.findIndex((r) => r.id === id);
    const rest = rows.filter((r) => r.id !== id);
    const next = rest.length ? rest : [this.emptyRow()];
    this.rows.set(next);
    this.errors.set([]);
    this.focusRow(next[Math.min(Math.max(index - 1, 0), next.length - 1)].id);
  }

  protected toPaste(): void {
    const text = rowsToText(this.rows().filter((r) => this.filled(r)));
    this.text.set(text);
    this.errors.set([]);
    this.mode.set('paste');
  }

  /** Back to rows: each non-empty line becomes a row (split at the first comma or semicolon). */
  protected toRows(): void {
    const rows = this.text().split(/\r?\n/).filter((line) => line.trim()).slice(0, LIST_MAX).map((line) => {
      const cut = line.search(/[,;]/);
      return { ...this.emptyRow(), email: (cut < 0 ? line : line.slice(0, cut)).trim(),
        name: cut < 0 ? '' : line.slice(cut + 1).trim() };
    });
    this.rows.set(rows.length ? rows : [this.emptyRow()]);
    this.errors.set([]);
    this.mode.set('rows');
  }

  /** Creates the census (all or nothing); true when it was created and handed to the wizard. */
  async create(): Promise<boolean> {
    this.failed.set(false);
    const source = this.mode() === 'rows' ? rowsToText(this.rows()) : this.text();
    const { entries, lines, errors } = parseList(source);
    if (errors.length === 0 && entries.length > LIST_MAX) errors.push({ line: lines[LIST_MAX], key: 'tooMany' });
    this.errors.set(errors);
    if (errors.length || entries.length === 0) return false;
    this.busy.set(true);
    try {
      const title = this.processTitle().trim() || this.translate.instant('admin.processForm.list.untitled');
      const name = `${title} · ${this.translate.instant('admin.processForm.list.suffix')}`.slice(0, 100);
      const result = await this.api.createFromList(name, entries);
      if (result.applied && result.census) {
        this.text.set('');
        this.rows.set([this.emptyRow()]);
        this.open.set(false);
        this.created.emit(result.census);
        return true;
      }
      // The service checks again; its line is the position in the list, mapped back to the line of the text (or row)
      const at = (n: number) => lines[n - 1] ?? n;
      this.errors.set([
        ...result.summary.invalidLines.map((i) => ({ line: at(i.line), key: 'invalid' as const })),
        ...result.summary.duplicates.map((d) => ({ line: at(d.line), key: 'repeated' as const })),
      ]);
      return false;
    } catch {
      this.failed.set(true);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private emptyRow(): Row {
    return { id: this.nextId++, email: '', name: '' };
  }

  private focusRow(id: number): void {
    setTimeout(() => {
      const input = this.host.nativeElement.querySelector<HTMLElement & { setFocus?: () => Promise<void> }>(
        `#census-row-${id}`);
      void input?.setFocus?.();
    }, 50);
  }
}
