import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageService } from '../../core/i18n/language.service';
import { VoterApiError, VoterApiService } from '../../core/voter/voter-api.service';
import { ShareLinkPage } from './share-link.page';

// IMP-91 (D-70): general link of a process. Synthetic data only.
describe('ShareLinkPage (enlace general)', () => {
  const api = { sharedProcess: vi.fn(), requestLink: vi.fn() };
  const process = { title: { es: 'Votación sintética' }, status: 'OPEN', opensAt: '2026-12-10T09:00:00Z',
    closesAt: '2026-12-10T18:00:00Z', defaultLanguage: 'es' };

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
