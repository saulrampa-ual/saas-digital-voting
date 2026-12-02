package com.saasvoting.ballotbox.domain.model;

import java.time.Instant;
import java.util.Map;
import java.util.Objects;

/**
 * Canonical text of the ballot whose hash goes in the OPENED event (RF-12, RNF-13).
 * <ul>
 *   <li>Version 1 (D-38): {@link BallotSnapshot#canonicalBallot()}, the vote type, blank vote, census size and the id
 *       and position of each option.</li>
 *   <li>Version 2 (IMP-85, D-66): version 1 plus the texts of the question, of every option and the title, in every
 *       language, so changing in the ballot box what the voter saw or what the result names is detected.</li>
 * </ul>
 * The version is chosen by the time of the OPENED event: that time is inside the event hash, so a process cannot be
 * moved before {@code textsSince} to fall back to version 1 without breaking the chain. Processes opened before
 * {@code textsSince} keep version 1, and their texts stay uncovered (limit of the change).
 */
public final class BallotFingerprint {

    private final Instant textsSince;

    public BallotFingerprint(Instant textsSince) {
        this.textsSince = Objects.requireNonNull(textsSince, "textsSince must not be null");
    }

    /** Canonical text for a ballot opened at {@code openedAt}. */
    public String canonical(BallotSnapshot ballot, Instant openedAt) {
        return coversTexts(openedAt) ? withTexts(ballot) : ballot.canonicalBallot();
    }

    /** A missing time is treated as the strict version (an OPENED event always has one). */
    public boolean coversTexts(Instant openedAt) {
        return openedAt == null || !openedAt.isBefore(textsSince);
    }

    static String withTexts(BallotSnapshot ballot) {
        StringBuilder text = new StringBuilder("ballot2|").append(ballot.canonicalBallot());
        texts(text, "q", ballot.question());
        for (BallotOption option : ballot.options()) {
            texts(text, "o" + option.id(), option.text());
        }
        texts(text, "t", ballot.title());
        return text.toString();
    }

    /** Fixed language order; each text with its length, so no text can be confused with the separators. */
    private static void texts(StringBuilder text, String field, Map<Language, String> values) {
        for (Language language : Language.values()) {
            String value = values.get(language);
            if (value != null) {
                text.append('|').append(field).append('.').append(language.code()).append(':')
                        .append(value.length()).append(':').append(value);
            }
        }
    }
}
