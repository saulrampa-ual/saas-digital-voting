import { afterEach, describe, expect, it } from 'vitest';
import { codeInFragment } from '../../features/voter/receipt-check.page';
import { codeLines, receiptCheckUrl } from './receipt-pdf';

// IMP-89: PDF receipt with a QR to the check. Synthetic receipt code.
const CODE = '0123456789abcdef'.repeat(4);

describe('receipt PDF helpers', () => {
  afterEach(() => history.replaceState(null, '', '/'));

  it('puts the code after «#» in the QR link, never in the path or the query', () => {
    expect(receiptCheckUrl('https://demo.test', 12, CODE)).toBe(`https://demo.test/recibo/12#${CODE}`);
  });

  it('splits the 64 characters into 4 lines of 4 groups', () => {
    expect(codeLines(CODE)).toEqual(Array(4).fill('0123 4567 89ab cdef'));
  });

  it('takes only a well-formed code from the fragment', () => {
    history.replaceState(null, '', `/recibo/12#${CODE.toUpperCase()}`);
    expect(codeInFragment()).toBe(CODE);
    history.replaceState(null, '', '/recibo/12#no-es-un-recibo');
    expect(codeInFragment()).toBeNull();
  });
});
