import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageService } from '../../core/i18n/language.service';
import { VoterApiError, VoterApiService } from '../../core/voter/voter-api.service';
import { VoterShareEntryService } from '../../core/voter/voter-share-entry.service';
import { ShareLinkPage } from './share-link.page';

// IMP-91 (D-70) and IMP-93 (D-74): general link of a process. Synthetic data only.
describe('ShareLinkPage (enlace general)', () => {
  const api = { sharedProcess: vi.fn(), requestLink: vi.fn(), requestShareCode: vi.fn() };
  // Before it opens the personal link is emailed (IMP-91); once open, the code (IMP-93).
  const process = { processId: 18, title: { es: 'Votación sintética' }, status: 'SCHEDULED',
    opensAt: '2099-12-10T09:00:00Z', closesAt: '2099-12-10T18:00:00Z', defaultLanguage: 'es',
    authentication: 'EMAIL_CODE' };
  const open_ = { ...process, status: 'OPEN', opensAt: '2026-01-01T09:00:00Z' };

  async function open() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideTranslateService(), { provide: VoterApiService, useValue: api },
        { provide: LanguageService, useValue: { current: signal('es') } }],
    });
    const fixture = TestBed.createComponent(ShareLinkPage);
    fixture.componentRef.setInput('shareId', 'abcdefghijklmnopqrstuv');
    const page = fixture.componentInstance as unknown as {
      ionViewWillEnter(): Promise<void>; submit(): Promise<void>;
      email: ReturnType<typeof signal<string>>; sent: () => string | null; invalid: () => boolean;
      notFound: () => boolean; tooMany: () => boolean;
    };
    await page.ionViewWillEnter();
    return page;
  }

  beforeEach(() => {
    api.sharedProcess.mockReset().mockResolvedValue(process);
    api.requestLink.mockReset().mockResolvedValue(undefined);
    api.requestShareCode.mockReset().mockResolvedValue(
      { expiresAt: '2099-12-10T10:10:00Z', resendAvailableAt: '2099-12-10T10:01:00Z' });
  });

  it('while open, asks for the code and goes to the code step with the URL of the general link', async () => {
    api.sharedProcess.mockResolvedValue(open_);
    const page = await open();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    page.email.set(' persona@ejemplo.test ');
    await page.submit();
    expect(api.requestShareCode).toHaveBeenCalledWith('abcdefghijklmnopqrstuv', 'persona@ejemplo.test');
    expect(api.requestLink).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/votar/p', 'abcdefghijklmnopqrstuv', 'acceso'], { skipLocationChange: true });
    const entry = TestBed.inject(VoterShareEntryService).take('abcdefghijklmnopqrstuv');
    expect(entry?.process.processId).toBe(18);
    expect(entry?.sent.maskedEmail).toBe('p•••@ejemplo.test');
  });

  it('with the institutional account, keeps emailing the personal link', async () => {
    api.sharedProcess.mockResolvedValue({ ...open_, authentication: 'INSTITUTIONAL_SSO' });
    const page = await open();
    page.email.set('persona@ejemplo.test');
    await page.submit();
    expect(api.requestShareCode).not.toHaveBeenCalled();
    expect(api.requestLink).toHaveBeenCalled();
  });

  it('sends the request and shows the same message whatever the answer means', async () => {
    const page = await open();
    page.email.set('  persona@ejemplo.test ');
    await page.submit();
    expect(api.requestLink).toHaveBeenCalledWith('abcdefghijklmnopqrstuv', 'persona@ejemplo.test');
    expect(page.sent()).toBe('persona@ejemplo.test');
  });

  it('does not call the service with a malformed email', async () => {
    const page = await open();
    page.email.set('no-es-un-correo');
    await page.submit();
    expect(api.requestLink).not.toHaveBeenCalled();
    expect(page.invalid()).toBe(true);
  });

  it('shows «enlace no válido» for an unknown link and «demasiadas peticiones» on 429', async () => {
    api.sharedProcess.mockRejectedValueOnce(new VoterApiError(404, {}));
    expect((await open()).notFound()).toBe(true);
    TestBed.resetTestingModule();
    const page = await open();
    api.requestLink.mockRejectedValueOnce(new VoterApiError(429, {}));
    page.email.set('persona@ejemplo.test');
    await page.submit();
    expect(page.tooMany()).toBe(true);
    expect(page.sent()).toBeNull();
  });
});
