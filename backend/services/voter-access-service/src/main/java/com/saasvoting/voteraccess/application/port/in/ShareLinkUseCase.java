package com.saasvoting.voteraccess.application.port.in;

import com.saasvoting.voteraccess.application.port.in.VoterAccessUseCase.AccessGranted;
import com.saasvoting.voteraccess.domain.model.ProcessSnapshot;
import com.saasvoting.voteraccess.domain.model.ShareLink;

import java.time.Instant;

/** IMP-91 (D-70): general link of a process to share by WhatsApp or similar. */
public interface ShareLinkUseCase {

    /** ADMIN of the organization: the general link of the process, created the first time. */
    ShareLink shareLink(String organizationId, long processId);

    /** Public: what the general link shows (title, dates, status); nothing about the roll. */
    ProcessSnapshot sharedProcess(String shareId);

    /**
     * Public: emails the personal link to {@code email} only if it is in the roll, has not voted, voting has not
     * finished and no email with the link is already on the way. The caller always gets the same answer.
     */
    void requestLink(String shareId, String email);

    /** IMP-93: times shown after asking for the code; computed from the policy, the same for any email. */
    record CodeRequested(Instant expiresAt, Instant resendAvailableAt) {
    }

    /**
     * IMP-93 (D-74), public: while the process is open and uses the email code, sends the 6-digit code to
     * {@code email} only if it is in the roll and has not voted. The email is looked up after answering, so neither
     * the answer nor its time says anything about the roll.
     */
    CodeRequested requestCode(String shareId, String email);

    /** IMP-93, public: same result as the code of the personal link; any failure is the same rejection. */
    AccessGranted verifyCode(String shareId, String email, String code);
}
