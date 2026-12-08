import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { CountedVotes, Result } from '../results/results.model';

export type LocalizedText = Partial<Record<'es' | 'en', string>>;
export type ProcessStatus = 'SCHEDULED' | 'OPEN' | 'CLOSED' | 'TALLIED' | 'ARCHIVED';

/** voter-access `LinkStatus` (screens V1, C3, V4). */
export interface LinkStatus {
  processId: number;
  title: LocalizedText;
  status: ProcessStatus;
  opensAt: string;
  closesAt: string;
  defaultLanguage: 'es' | 'en';
  /** RF-05b (D-48): how the voter proves who they are. */
  authentication?: 'EMAIL_CODE' | 'INSTITUTIONAL_SSO';
}

/** IMP-91: what the general link of a process shows (`SharedProcess`); nothing about the roll. */
export interface SharedProcess {
  /** IMP-93: for the ballot and the receipt when voting from the general link. */
  processId: number;
  title: LocalizedText;
  status: ProcessStatus;
  opensAt: string;
  closesAt: string;
  defaultLanguage: 'es' | 'en';
  /** IMP-93: the code from the general link only for EMAIL_CODE. */
  authentication: 'EMAIL_CODE' | 'INSTITUTIONAL_SSO';
}

/** IMP-93 (D-74): the same for any email. */
export interface ShareCodeRequested {
  expiresAt: string;
  resendAvailableAt: string;
}

export interface CodeSent {
  maskedEmail: string;
  expiresAt: string;
  resendAvailableAt: string;
}

export interface AccessGranted {
  hasVoted: boolean;
  votedOn: string | null;
  votingToken: string | null;
  votingTokenExpiresAt: string | null;
  /** Only once tallied (D-41): sent to ballot-box in a header to see the result. */
  resultsToken?: string | null;
  resultsTokenExpiresAt?: string | null;
}

export interface BallotOption {
  id: number;
  position: number;
  text: LocalizedText;
}

/** ballot-box `Ballot` with every translation, so changing language keeps the selection (RF-20). */
export interface Ballot {
  processId: number;
  voteType: 'SINGLE_CHOICE' | 'YES_NO_ABSTAIN';
  question: LocalizedText;
  options: BallotOption[];
  blankVoteEnabled: boolean;
  closesAt: string;
}

export type Selection = { optionId: number } | { blank: true };

/** Normalized API error: HTTP status (0 = no connection) and the extra fields of the problem details. */
export class VoterApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: Record<string, unknown>,
    /** Seconds of the `Retry-After` header, when the response carries one that can be read. */
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(`Voter API error ${status}`);
  }

  /**
   * IMP-50: 429 of the gateway (limit per client address, IMP-21), which has no problem details. The 429 of
   * voter-access («wait before asking for another code») always says when the next code can be requested.
   */
  get rateLimited(): boolean {
    return this.status === 429 && this.problem['resendAvailableAt'] === undefined;
  }

  get processStatus(): ProcessStatus | null {
    return (this.problem['processStatus'] as ProcessStatus | undefined) ?? null;
  }
}

/**
 * Calls of the voter PWA to voter-access (RF-08) and ballot-box (RF-09, RF-10, RF-15 with D-41). No Keycloak token is
 * ever attached (see app.config). The personal link, the code, the voting token and the results token are kept only
 * in memory, never stored.
 */
@Injectable({ providedIn: 'root' })
export class VoterApiService {
  private readonly http = inject(HttpClient);
  private readonly access = `${APP_CONFIG.apiBaseUrl}/api/v1/voter-access/links`;
  private readonly share = `${APP_CONFIG.apiBaseUrl}/api/v1/voter-access/share`;
  private readonly ballotBox = `${APP_CONFIG.apiBaseUrl}/api/v1/ballot-box/processes`;
  private readonly voterResults = `${APP_CONFIG.apiBaseUrl}/api/v1/ballot-box/voter/processes`;

  /** IMP-91 (D-70): process of the general link. */
  sharedProcess(shareId: string): Promise<SharedProcess> {
    return this.call(this.http.get<SharedProcess>(`${this.share}/${encodeURIComponent(shareId)}`));
  }

  /** IMP-91: the personal link goes to that email only if it is in the roll; the answer is always the same. */
  requestLink(shareId: string, email: string): Promise<void> {
    return this.call(this.http.post<void>(`${this.share}/${encodeURIComponent(shareId)}/link-requests`, { email }));
  }

  /** IMP-93 (D-74): the 6-digit code to that email only if it is in the roll; the answer is always the same. */
  requestShareCode(shareId: string, email: string): Promise<ShareCodeRequested> {
    return this.call(
      this.http.post<ShareCodeRequested>(`${this.share}/${encodeURIComponent(shareId)}/codes`, { email }),
    );
  }

  /** IMP-93: same answer as {@link verifyCode}; any failure is one 400 without remaining attempts. */
  verifyShareCode(shareId: string, email: string, code: string): Promise<AccessGranted> {
    return this.call(
      this.http.post<AccessGranted>(`${this.share}/${encodeURIComponent(shareId)}/codes/verify`, { email, code }),
    );
  }

  linkStatus(linkToken: string): Promise<LinkStatus> {
    return this.call(this.http.get<LinkStatus>(`${this.access}/${encodeURIComponent(linkToken)}`));
  }

  sendCode(linkToken: string): Promise<CodeSent> {
    return this.call(this.http.post<CodeSent>(`${this.access}/${encodeURIComponent(linkToken)}/otp`, null));
  }

  verifyCode(linkToken: string, code: string): Promise<AccessGranted> {
    return this.call(
      this.http.post<AccessGranted>(`${this.access}/${encodeURIComponent(linkToken)}/otp/verify`, { code }),
    );
  }

  /** RF-05b (D-48): the ID token of the institutional account, in the body. */
  verifyInstitutionalAccount(linkToken: string, idToken: string): Promise<AccessGranted> {
    return this.call(
      this.http.post<AccessGranted>(`${this.access}/${encodeURIComponent(linkToken)}/sso`, { idToken }),
    );
  }

  /** IMP-31: the ballot is given only with a valid voting token, sent in a header (never in the URL). */
  ballot(processId: number, votingToken: string): Promise<Ballot> {
    return this.call(this.http.get<Ballot>(`${this.ballotBox}/${processId}/ballot`, {
      headers: new HttpHeaders({ 'X-Voting-Token': votingToken }),
    }));
  }

  castVote(processId: number, votingToken: string, selection: Selection): Promise<{ receiptCode: string }> {
    return this.call(
      this.http.post<{ receiptCode: string }>(`${this.ballotBox}/${processId}/votes`, { votingToken, selection }),
    );
  }

  receiptPresent(processId: number, receiptCode: string): Promise<boolean> {
    return this.call(
      this.http.get<{ present: boolean }>(
        `${this.ballotBox}/${processId}/receipts/${encodeURIComponent(receiptCode)}`,
      ),
    ).then((result) => result.present);
  }

  /** D-41: the result for a person of the roll. The token goes in a header, never in the URL. */
  result(processId: number, resultsToken: string): Promise<Result> {
    return this.call(this.http.get<Result>(`${this.voterResults}/${processId}/results`, {
      headers: new HttpHeaders({ 'X-Results-Token': resultsToken }),
    }));
  }

  /** IMP-89: the minutes in PDF (same file as the console), with the results token in a header (D-41). */
  minutes(processId: number, resultsToken: string, lang: string): Promise<Blob> {
    return this.call(this.http.get(`${this.voterResults}/${processId}/results/minutes`, {
      headers: new HttpHeaders({ 'X-Results-Token': resultsToken }), params: { lang }, responseType: 'blob',
    }));
  }

  countedVotes(processId: number, resultsToken: string): Promise<CountedVotes> {
    return this.call(this.http.get<CountedVotes>(`${this.voterResults}/${processId}/results/counted-votes`, {
      headers: new HttpHeaders({ 'X-Results-Token': resultsToken }),
    }));
  }

  private async call<T>(request: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(request);
    } catch (error) {
      if (error instanceof HttpErrorResponse) {
        const problem = typeof error.error === 'object' && error.error !== null ? error.error : {};
        const retryAfter = Number.parseInt(error.headers?.get('Retry-After') ?? '', 10);
        throw new VoterApiError(error.status, problem as Record<string, unknown>,
          Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null);
      }
      throw error;
    }
  }
}
