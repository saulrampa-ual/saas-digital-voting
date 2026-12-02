package com.saasvoting.ballotbox.domain.model;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

/** IMP-85 (D-66): version 2 of the canonical ballot, chosen by the time of the OPENED event. */
class BallotFingerprintTest {

    private static final Instant CUT_OFF = Instant.parse("2026-12-01T13:00:00Z");
    private static final BallotFingerprint FINGERPRINT = new BallotFingerprint(CUT_OFF);

    @Test
    void choosesTheVersionByTheOpeningTime() {
        BallotSnapshot ballot = ballot("¿Pregunta?", "A", "B");

        assertEquals(ballot.canonicalBallot(), FINGERPRINT.canonical(ballot, CUT_OFF.minusMillis(1)));
        assertTrue(FINGERPRINT.canonical(ballot, CUT_OFF).startsWith("ballot2|" + ballot.canonicalBallot()));
        assertFalse(FINGERPRINT.coversTexts(CUT_OFF.minusMillis(1)));
        assertTrue(FINGERPRINT.coversTexts(CUT_OFF));
    }

    @Test
    void anyChangedTextChangesVersionTwoButNotVersionOne() {
        BallotSnapshot original = ballot("¿Pregunta?", "A", "B");
        BallotSnapshot swapped = ballot("¿Pregunta?", "B", "A");

        assertNotEquals(FINGERPRINT.canonical(original, CUT_OFF), FINGERPRINT.canonical(swapped, CUT_OFF));
        assertEquals(original.canonicalBallot(), swapped.canonicalBallot());
    }

    @Test
    void coversEveryLanguageOfQuestionOptionsAndTitle() {
        String canonical = FINGERPRINT.canonical(ballot("¿Pregunta?", "A", "B"), CUT_OFF);

        assertTrue(canonical.contains("|q.es:10:¿Pregunta?"));
        assertTrue(canonical.contains("|q.en:9:Question?"));
        assertTrue(canonical.contains("|o3.es:1:A"));
        assertTrue(canonical.contains("|o4.en:8:Option B"));
        assertTrue(canonical.contains("|t.es:6:Título"));
    }

    private static BallotSnapshot ballot(String question, String optionA, String optionB) {
        return new BallotSnapshot(7, "org-test", ProcessStatus.SCHEDULED, CUT_OFF, CUT_OFF.plusSeconds(3600),
                VoteType.SINGLE_CHOICE, Map.of(Language.ES, question, Language.EN, "Question?"),
                List.of(new BallotOption(3, 1, Map.of(Language.ES, optionA, Language.EN, "Option A")),
                        new BallotOption(4, 2, Map.of(Language.ES, optionB, Language.EN, "Option B"))),
                false, 10, ResultsVisibility.CENSUS_ONLY, null, null, Map.of(Language.ES, "Título"));
    }
}
