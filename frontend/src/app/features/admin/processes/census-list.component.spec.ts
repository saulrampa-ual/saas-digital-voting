import { describe, expect, it } from 'vitest';
import { parseList } from './census-list.component';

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
});
