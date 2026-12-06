package com.saasvoting.voteraccess.application.port.in;

import com.saasvoting.voteraccess.domain.model.ProcessSnapshot;
import com.saasvoting.voteraccess.domain.model.ShareLink;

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
}
