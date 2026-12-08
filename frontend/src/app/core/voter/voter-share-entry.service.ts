import { Injectable } from '@angular/core';
import { CodeSent, LinkStatus } from './voter-api.service';

/** IMP-93 (D-74): what the general link hands to the voter flow after asking for the code. */
export interface ShareEntry {
  shareId: string;
  email: string;
  process: LinkStatus;
  sent: CodeSent;
}

/**
 * IMP-93: keeps the email typed on the general link in memory only, from the general link page to the voter flow.
 * Taken once: reloading the page goes back to the general link (nothing is stored in the browser or the URL).
 */
@Injectable({ providedIn: 'root' })
export class VoterShareEntryService {
  private entry: ShareEntry | null = null;

  put(entry: ShareEntry): void {
    this.entry = entry;
  }

  take(shareId: string): ShareEntry | null {
    const entry = this.entry?.shareId === shareId ? this.entry : null;
    this.entry = null;
    return entry;
  }
}

/** Same masking as voter-access (`RollEntry.maskedEmail`): first letter and domain. */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  return at <= 0 ? '•••' : `${email.charAt(0)}•••${email.substring(at)}`;
}
