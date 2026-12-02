package com.saasvoting.ballotbox.domain.model;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

class ChainVerifierTest {

    private static final Instant NOW = Instant.parse("2026-10-31T12:00:00Z");
    /** Processes opened before the cut-off keep version 1 of the canonical ballot (D-38). */
    private static final BallotFingerprint BEFORE_CUTOFF = new BallotFingerprint(NOW.plusSeconds(3600));
    /** IMP-85: processes opened after the cut-off fix the texts too (version 2). */
    private static final BallotFingerprint WITH_TEXTS = new BallotFingerprint(NOW.minusSeconds(3600));

    @Test
    void verifiesClosedChainAndMatchingVoteAndReceiptCounts() {
        Fixture fixture = fixture();

        ChainCheck check = ChainVerifier.verify(BEFORE_CUTOFF, fixture.ballot(), fixture.events(), fixture.head(), 1, 1, NOW);

        assertTrue(check.intact());
        assertTrue(check.problems().isEmpty());
    }

    @Test
    void detectsChangedHashBrokenLinkSequenceHeadFinalHashAndCount() {
        Fixture fixture = fixture();
        AuditEvent vote = fixture.events().get(1);
        AuditEvent altered = new AuditEvent(vote.processId(), vote.sequence() + 1, vote.type(), vote.occurredAt(),
                vote.payloadHash(), vote.previousHash(), "f".repeat(64));
        List<AuditEvent> alteredEvents = List.of(fixture.events().getFirst(), altered, fixture.events().getLast());

        ChainHead alteredHead = new ChainHead(7, 4, "a".repeat(64));
        ChainCheck check = ChainVerifier.verify(BEFORE_CUTOFF, fixture.ballot().withFinalHash("b".repeat(64)), alteredEvents,
                alteredHead, 2, 1, NOW);

        assertFalse(check.intact());
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.HASH_MISMATCH));
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.BROKEN_LINK));
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.HEAD_MISMATCH));
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.VOTE_COUNT_MISMATCH));
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.FINAL_HASH_MISMATCH));
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.SEQUENCE_GAP));
    }

    @Test
    void detectsDeletedVoteEventAgainstStoredVotesAndChainHead() {
        Fixture fixture = fixture();
        List<AuditEvent> withoutVote = List.of(fixture.events().getFirst(), fixture.events().getLast());

        ChainCheck check = ChainVerifier.verify(BEFORE_CUTOFF, fixture.ballot(), withoutVote, fixture.head(), 1, 1, NOW);

        assertFalse(check.intact());
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.VOTE_COUNT_MISMATCH));
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.SEQUENCE_GAP));
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.BROKEN_LINK));
    }

    @Test
    void detectsInsertedVoteEventAndClosedCountMismatch() {
        Fixture fixture = fixture();
        AuditEvent inserted = AuditEvent.next(fixture.events().get(1).asHead(),
                AuditEventType.VOTE_RECEIVED, NOW, "synthetic-extra-vote");
        AuditEvent closed = AuditEvent.next(inserted.asHead(), AuditEventType.CLOSED, NOW, "closed|7|2");
        List<AuditEvent> withInsertedVote = List.of(fixture.events().get(0), fixture.events().get(1), inserted,
                closed);

        ChainCheck check = ChainVerifier.verify(BEFORE_CUTOFF, fixture.ballot(), withInsertedVote, closed.asHead(), 1, 1, NOW);

        assertFalse(check.intact());
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.VOTE_COUNT_MISMATCH));
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.FINAL_HASH_MISMATCH));
    }

    @Test
    void detectsAlteredClosedEventAndFinalHash() {
        Fixture fixture = fixture();
        AuditEvent originalClosed = fixture.events().getLast();
        AuditEvent alteredClosed = new AuditEvent(originalClosed.processId(), originalClosed.sequence(),
                originalClosed.type(), originalClosed.occurredAt(), AuditEvent.sha256("closed|7|99"),
                originalClosed.previousHash(), originalClosed.eventHash());
        List<AuditEvent> alteredEvents = List.of(fixture.events().get(0), fixture.events().get(1), alteredClosed);

        ChainCheck check = ChainVerifier.verify(BEFORE_CUTOFF, fixture.ballot().withFinalHash("b".repeat(64)), alteredEvents,
                fixture.head(), 1, 1, NOW);

        assertFalse(check.intact());
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.HASH_MISMATCH));
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.CLOSED_COUNT_MISMATCH));
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.FINAL_HASH_MISMATCH));
    }

    @Test
    void detectsBallotChangedAfterOpened() {
        Fixture fixture = fixture();
        BallotSnapshot original = fixture.ballot();
        BallotSnapshot changed = new BallotSnapshot(original.processId(), original.organizationId(), original.status(),
                original.opensAt(), original.closesAt(), original.voteType(), original.question(),
                List.of(new BallotOption(99, 1, Map.of(Language.ES, "Otra opción", Language.EN, "Another option"))),
                original.blankVoteEnabled(), original.eligibleVoters(), original.resultsVisibility(),
                original.resultsPublicId(), original.finalHash(), original.title());

        ChainCheck check = ChainVerifier.verify(BEFORE_CUTOFF, changed, fixture.events(), fixture.head(), 1, 1, NOW);

        assertFalse(check.intact());
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.BALLOT_MISMATCH));
    }

    @Test
    void detectsReceiptCountThatDoesNotMatchVotes() {
        Fixture fixture = fixture();

        ChainCheck check = ChainVerifier.verify(BEFORE_CUTOFF, fixture.ballot(), fixture.events(), fixture.head(), 1, 0, NOW);

        assertFalse(check.intact());
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.VOTE_COUNT_MISMATCH));
    }

    @Test
    void versionTwoVerifiesAnUnchangedBallotWithItsTexts() {
        Fixture fixture = fixture(WITH_TEXTS);

        ChainCheck check = ChainVerifier.verify(WITH_TEXTS, fixture.ballot(), fixture.events(), fixture.head(), 1, 1, NOW);

        assertTrue(check.intact());
    }

    @Test
    void versionTwoDetectsSwappedOptionTexts() {
        Fixture fixture = fixture(WITH_TEXTS);
        BallotSnapshot b = fixture.ballot();
        List<BallotOption> swapped = List.of(
                new BallotOption(3, 1, b.options().get(1).text()), new BallotOption(4, 2, b.options().get(0).text()));

        ChainCheck check = ChainVerifier.verify(WITH_TEXTS, withTexts(b, b.question(), swapped, b.title()),
                fixture.events(), fixture.head(), 1, 1, NOW);

        assertFalse(check.intact());
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.BALLOT_MISMATCH));
    }

    @Test
    void versionTwoDetectsChangedQuestionAndTitleInAnyLanguage() {
        Fixture fixture = fixture(WITH_TEXTS);
        BallotSnapshot b = fixture.ballot();
        BallotSnapshot question = withTexts(b, Map.of(Language.ES, "Pregunta", Language.EN, "Question (changed)"),
                b.options(), b.title());
        BallotSnapshot title = withTexts(b, b.question(), b.options(), Map.of(Language.ES, "Otro título",
                Language.EN, "Title"));

        assertFalse(ChainVerifier.verify(WITH_TEXTS, question, fixture.events(), fixture.head(), 1, 1, NOW).intact());
        assertFalse(ChainVerifier.verify(WITH_TEXTS, title, fixture.events(), fixture.head(), 1, 1, NOW).intact());
    }

    @Test
    void versionOneChainIsNotAcceptedWhenOpenedAfterTheCutOff() {
        // A process opened after the cut-off must carry version 2: an OPENED event with version 1 does not verify,
        // so nobody can store a version-1 hash to leave the texts uncovered.
        Fixture fixture = fixture(BEFORE_CUTOFF);

        ChainCheck check = ChainVerifier.verify(WITH_TEXTS, fixture.ballot(), fixture.events(), fixture.head(), 1, 1, NOW);

        assertFalse(check.intact());
        assertTrue(check.problems().stream().anyMatch(p -> p.code() == ChainProblem.Code.BALLOT_MISMATCH));
    }

    @Test
    void versionOneStillVerifiesProcessesOpenedBeforeTheCutOffWithoutCoveringTexts() {
        Fixture fixture = fixture(BEFORE_CUTOFF);
        BallotSnapshot b = fixture.ballot();
        BallotSnapshot changedTexts = withTexts(b, Map.of(Language.ES, "Otra pregunta", Language.EN, "Question"),
                b.options(), b.title());

        assertTrue(ChainVerifier.verify(BEFORE_CUTOFF, b, fixture.events(), fixture.head(), 1, 1, NOW).intact());
        // Known limit of version 1 (C11/C12 of the RNF-13 test): texts are not covered
        assertTrue(ChainVerifier.verify(BEFORE_CUTOFF, changedTexts, fixture.events(), fixture.head(), 1, 1, NOW)
                .intact());
    }

    private static Fixture fixture() {
        return fixture(BEFORE_CUTOFF);
    }

    private static BallotSnapshot ballot(Map<Language, String> question, List<BallotOption> options,
            Map<Language, String> title) {
        return new BallotSnapshot(7, "org-test", ProcessStatus.CLOSED,
                NOW.minusSeconds(120), NOW.minusSeconds(60), VoteType.SINGLE_CHOICE, question, options,
                true, 1, ResultsVisibility.CENSUS_ONLY, UUID.randomUUID(), null, title);
    }

    private static BallotSnapshot withTexts(BallotSnapshot b, Map<Language, String> question, List<BallotOption> options,
            Map<Language, String> title) {
        return new BallotSnapshot(b.processId(), b.organizationId(), b.status(), b.opensAt(), b.closesAt(),
                b.voteType(), question, options, b.blankVoteEnabled(), b.eligibleVoters(), b.resultsVisibility(),
                b.resultsPublicId(), b.finalHash(), title);
    }

    private static Fixture fixture(BallotFingerprint fingerprint) {
        BallotSnapshot ballot = ballot(Map.of(Language.ES, "Pregunta", Language.EN, "Question"),
                List.of(new BallotOption(3, 1, Map.of(Language.ES, "Sí", Language.EN, "Yes")),
                        new BallotOption(4, 2, Map.of(Language.ES, "No", Language.EN, "No"))),
                Map.of(Language.ES, "Título", Language.EN, "Title"));
        Instant openedAt = NOW.minusSeconds(120);
        AuditEvent opened = AuditEvent.next(ChainHead.empty(7), AuditEventType.OPENED, openedAt,
                fingerprint.canonical(ballot, openedAt));
        AuditEvent vote = AuditEvent.next(opened.asHead(), AuditEventType.VOTE_RECEIVED, NOW, "vote-received");
        AuditEvent closed = AuditEvent.next(vote.asHead(), AuditEventType.CLOSED, NOW,
                "closed|7|1");
        return new Fixture(ballot.withFinalHash(closed.eventHash()), List.of(opened, vote, closed), closed.asHead());
    }

    private record Fixture(BallotSnapshot ballot, List<AuditEvent> events, ChainHead head) { }
}
