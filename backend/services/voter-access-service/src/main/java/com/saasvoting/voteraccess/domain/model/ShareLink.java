package com.saasvoting.voteraccess.domain.model;

import java.time.Instant;
import java.util.Objects;

/**
 * IMP-91 (D-70): general link of a process ({@code /votar/p/<shareId>}), to share by WhatsApp or similar. It is not a
 * credential: it only lets someone ask for the personal link to be emailed to an address of the roll.
 */
public record ShareLink(long processId, String shareId, Instant createdAt) {

    public ShareLink {
        Objects.requireNonNull(shareId, "shareId must not be null");
        Objects.requireNonNull(createdAt, "createdAt must not be null");
    }
}
