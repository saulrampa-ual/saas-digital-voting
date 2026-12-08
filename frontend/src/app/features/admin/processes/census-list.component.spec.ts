import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { describe, expect, it, vi } from 'vitest';
import { CensusApiService } from '../../../core/admin/census-api.service';
import { CensusListComponent, parseList, rowsToText } from './census-list.component';

// IMP-87: list written in the step «Censo» of the wizard, one person per line «email, name». Synthetic data only.
describe('parseList', () => {
  it('reads one person per line, with a comma or a semicolon, skipping empty lines', () => {
    const { entries, lines, errors } = parseList('Ana@Ejemplo.test, Ana García\n\nluis@ejemplo.test; Luis Pérez\n');
    expect(errors).toEqual([]);
    expect(entries).toEqual([
      { email: 'ana@ejemplo.test', fullName: 'Ana García' },
      { email: 'luis@ejemplo.test', fullName: 'Luis Pérez' },
    ]);
    expect(lines).toEqual([1, 3]);
  });

  it('reports each wrong line with the line number the person sees', () => {
    const { errors } = parseList('sin coma\nno-es-correo, Nombre\nana@ejemplo.test,\nana@ejemplo.test, Ana\nANA@ejemplo.test, Ana otra vez');
    expect(errors).toEqual([
      { line: 1, key: 'format' },
      { line: 2, key: 'email' },
      { line: 3, key: 'name' },
      { line: 5, key: 'repeated' },
    ]);
  });

  // IMP-92: rows (Correo, Nombre) become the same text, one line per row, so row n is line n.
  it('reads the rows with the same rules, row n being line n', () => {
    const text = rowsToText([
      { email: 'Ana@Ejemplo.test ', name: ' Ana García' },
      { email: '', name: '' },
      { email: 'luis@ejemplo.test', name: '' },
      { email: 'ana@ejemplo.test', name: 'Otra Ana' },
    ]);
    const { entries, errors } = parseList(text);
    expect(entries).toEqual([{ email: 'ana@ejemplo.test', fullName: 'Ana García' }]);
    expect(errors).toEqual([{ line: 3, key: 'name' }, { line: 4, key: 'repeated' }]);
  });
});

// IMP-99: the unsaved list survives a change of step or a reload of this tab, and «Siguiente» can create it.
describe('CensusListComponent (lista sin guardar)', () => {
  type List = { open: { set(v: boolean): void }; setRow(id: number, f: 'email' | 'name', v: string): void;
    rows(): { id: number; email: string; name: string }[]; pending(): boolean; create(): Promise<boolean> };

  function mount(createFromList = vi.fn()) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideTranslateService(), { provide: CensusApiService, useValue: { createFromList } }] });
    const fixture = TestBed.createComponent(CensusListComponent);
    fixture.componentRef.setInput('storageKey', 'vv.processDraft:test:new:census-list');
    fixture.detectChanges();
    return { fixture, list: fixture.componentInstance as unknown as List };
  }

  it('keeps the rows in this tab and restores them in a new instance', () => {
    sessionStorage.clear();
    const first = mount().list;
    first.open.set(true);
    first.setRow(first.rows()[0].id, 'email', 'ana@ejemplo.test');
    first.setRow(first.rows()[0].id, 'name', 'Ana');
    TestBed.tick();
    const again = mount().list;
    expect(again.rows()[0]).toMatchObject({ email: 'ana@ejemplo.test', name: 'Ana' });
    expect(again.pending()).toBe(true);
    sessionStorage.clear();
  });

  it('creates the census from the rows and forgets them', async () => {
    sessionStorage.clear();
    const createFromList = vi.fn().mockResolvedValue({ applied: true, census: { id: 9, name: 'x', voterCount: 1, frozen: false },
      summary: { invalidLines: [], duplicates: [] } });
    const { fixture, list } = mount(createFromList);
    const created = vi.fn();
    fixture.componentInstance.created.subscribe(created);
    list.open.set(true);
    list.setRow(list.rows()[0].id, 'email', 'ana@ejemplo.test');
    list.setRow(list.rows()[0].id, 'name', 'Ana');
    expect(await list.create()).toBe(true);
    TestBed.tick();
    expect(createFromList).toHaveBeenCalledWith(expect.any(String), [{ email: 'ana@ejemplo.test', fullName: 'Ana' }]);
    expect(created).toHaveBeenCalled();
    expect(sessionStorage.getItem('vv.processDraft:test:new:census-list')).toBeNull();
  });
});
