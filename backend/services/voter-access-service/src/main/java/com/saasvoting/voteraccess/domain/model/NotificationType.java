package com.saasvoting.voteraccess.domain.model;

/** Kinds of voter notification (RI-11, RF-17): invitation, reminder to who has not voted yet, closing notice (D-45). */
public enum NotificationType {
    INVITATION,
    REMINDER,
    CLOSING,
    /**
     * IMP-91 (D-70): the person asked for their link from the general link of the process. Same content as the
     * invitation; like a reminder it is not listed when it fails (it would tell who asked, and so who had not voted).
     */
    LINK_REQUEST,
    /**
     * Tutor meeting 04/12/2026 (D-72): the result is published (TALLIED); sent to everybody in the roll with a new
     * personal link to see it and download the minutes. Sent to everybody, so listing a failure reveals nothing.
     */
    RESULTS
}
