import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminProviders } from '../../../../testing/admin-test-doubles';
import { NotificationsApiService } from '../../../core/admin/notifications-api.service';
import { ShareLinkPanelComponent } from './share-link-panel.component';

// IMP-91 (D-70): general link of a process for WhatsApp. Synthetic data only.
describe('ShareLinkPanelComponent', () => {
  const shareLink = vi.fn();

  beforeEach(() => {
    shareLink.mockReset();
    TestBed.configureTestingModule({
      providers: [...adminProviders(['ADMIN']), { provide: NotificationsApiService, useValue: { shareLink } }],
    });
  });

  it('asks for the link only when pressed and builds the WhatsApp message with it', async () => {
    shareLink.mockResolvedValue({ processId: 7, shareId: 'abc', url: 'https://demo.test/votar/p/abc' });
    const fixture = TestBed.createComponent(ShareLinkPanelComponent);
    fixture.componentRef.setInput('processId', 7);
    fixture.componentRef.setInput('processTitle', 'Votación sintética');
    fixture.detectChanges();
    expect(shareLink).not.toHaveBeenCalled();

    (fixture.nativeElement.querySelector('ion-button') as HTMLElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(shareLink).toHaveBeenCalledWith(7);
    // [href] on ion-button is a property of the component, not an attribute
    const whatsApp = fixture.nativeElement.querySelector('ion-button[color="success"]') as HTMLElement & { href?: string };
    expect(whatsApp.href).toContain('https://wa.me/?text=');
    expect(decodeURIComponent(whatsApp.href!)).toContain('https://demo.test/votar/p/abc');
  });
});
