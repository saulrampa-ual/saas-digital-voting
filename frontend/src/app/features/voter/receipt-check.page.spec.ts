import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageService } from '../../core/i18n/language.service';
import { VoterApiService } from '../../core/voter/voter-api.service';
import { ReceiptCheckPage } from './receipt-check.page';

// IMP-89: the QR of the PDF receipt opens /recibo/<id>#<code> and the check runs by itself. Found by the E2E test of
// 06/12/2026: it did not run because it was started before the input processId was set. Synthetic code.
const CODE = '0123456789abcdef'.repeat(4);

describe('ReceiptCheckPage (QR del comprobante)', () => {
  const api = { receiptPresent: vi.fn() };

  beforeEach(() => {
    api.receiptPresent.mockReset().mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideTranslateService(), { provide: VoterApiService, useValue: api },
        { provide: LanguageService, useValue: { current: signal('es') } }],
    });
  });
  afterEach(() => history.replaceState(null, '', '/'));

  it('checks the code of the fragment straight away', async () => {
    history.replaceState(null, '', `/recibo/12#${CODE}`);
    const fixture = TestBed.createComponent(ReceiptCheckPage);
    fixture.componentRef.setInput('processId', '12');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(api.receiptPresent).toHaveBeenCalledWith(12, CODE);
  });

  it('does nothing by itself without a code in the fragment', async () => {
    history.replaceState(null, '', '/recibo/12');
    const fixture = TestBed.createComponent(ReceiptCheckPage);
    fixture.componentRef.setInput('processId', '12');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(api.receiptPresent).not.toHaveBeenCalled();
  });
});
