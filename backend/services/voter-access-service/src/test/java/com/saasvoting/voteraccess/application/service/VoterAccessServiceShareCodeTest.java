package com.saasvoting.voteraccess.application.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.saasvoting.voteraccess.application.port.in.VoterAccessUseCase.AccessGranted;
import com.saasvoting.voteraccess.application.port.out.Mailer;
import com.saasvoting.voteraccess.application.port.out.Mailer.MailMessage;
import com.saasvoting.voteraccess.application.port.out.ResultsTokenRepository;
import com.saasvoting.voteraccess.application.port.out.RollRepository;
import com.saasvoting.voteraccess.application.port.out.SecretGenerator;
import com.saasvoting.voteraccess.application.port.out.SnapshotRepository;
import com.saasvoting.voteraccess.application.port.out.UnitOfWork;
import com.saasvoting.voteraccess.application.port.out.VoterIdentityVerifier;
import com.saasvoting.voteraccess.application.port.out.VotingTokenRepository;
import com.saasvoting.voteraccess.domain.model.AccessCredential;
import com.saasvoting.voteraccess.domain.model.AccessPolicy;
import com.saasvoting.voteraccess.domain.model.Language;
import com.saasvoting.voteraccess.domain.model.Participation;
import com.saasvoting.voteraccess.domain.model.ProcessNotOpenException;
import com.saasvoting.voteraccess.domain.model.ProcessSnapshot;
import com.saasvoting.voteraccess.domain.model.ProcessStatus;
import com.saasvoting.voteraccess.domain.model.ResultsVisibility;
import com.saasvoting.voteraccess.domain.model.RollEntry;
import com.saasvoting.voteraccess.domain.model.ShareCodeRejectedException;
import com.saasvoting.voteraccess.domain.model.VoterAuthentication;
import com.saasvoting.voteraccess.domain.model.VotingToken;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * IMP-93 (D-74): code by email from the general link, without a personal link. Same limits as the code of the personal
 * link; every failure of the check is the same rejection, so the answer never says who is in the roll. Synthetic data
 * only.
 */
class VoterAccessServiceShareCodeTest {

    private static final Instant NOW = Instant.parse("2026-12-08T12:00:00Z");
    private static final long PROCESS_ID = 18;
    private static final String EMAIL = "p01@verivoto.test";

    private final UUID entryId = UUID.randomUUID();
    private final RollEntry entry = new RollEntry(entryId, PROCESS_ID, 31L, "Persona Sintética 1", EMAIL, Language.ES);
    private final SnapshotRepository snapshots = mock(SnapshotRepository.class);
    private final RollRepository roll = mock(RollRepository.class);
    private final VotingTokenRepository tokens = mock(VotingTokenRepository.class);
    private final ResultsTokenRepository resultsTokens = mock(ResultsTokenRepository.class);
    private final SecretGenerator secrets = mock(SecretGenerator.class);
    private final Mailer mailer = mock(Mailer.class);
    private final VoterMessages messages = mock(VoterMessages.class);
    private final UnitOfWork unitOfWork = new UnitOfWork() {
        @Override
        public <T> T inTransaction(Supplier<T> work) {
            return work.get();
        }
    };
    private final VoterAccessService service = new VoterAccessService(snapshots, roll, tokens, resultsTokens, secrets,
            mailer, messages, AccessPolicy.DEFAULT, unitOfWork, Clock.fixed(NOW, ZoneOffset.UTC),
            mock(VoterIdentityVerifier.class));

    @BeforeEach
    void setUp() {
        when(secrets.hash(anyString())).thenAnswer(invocation -> "hash:" + invocation.getArgument(0));
        when(secrets.newAccessCode()).thenReturn("123456");
        when(secrets.newVotingToken()).thenReturn("synthetic-voting-token");
        when(roll.findEntryByEmail(PROCESS_ID, EMAIL)).thenReturn(Optional.of(entry));
        when(roll.findParticipation(entryId)).thenReturn(Participation.notVoted(entryId));
        when(roll.lockCredential(entryId)).thenReturn(AccessCredential.empty(entryId));
        when(messages.accessCode(any(), any(), anyString(), anyLong(), anyBoolean()))
                .thenReturn(new MailMessage(EMAIL, "Su código de acceso", "123456"));
        process(ProcessStatus.OPEN);
    }

    @Test
    void personOfTheRollGetsTheCodeByEmailAndOnlyItsHashIsStored() {
        service.sendCodeByEmail(PROCESS_ID, "  P01@Verivoto.TEST ");

        ArgumentCaptor<AccessCredential> saved = ArgumentCaptor.forClass(AccessCredential.class);
        verify(roll).save(saved.capture());
        assertEquals("hash:" + entryId + ":123456", saved.getValue().otpHash());
        assertEquals(NOW.plus(AccessPolicy.DEFAULT.codeValidity()), saved.getValue().otpExpiresAt());
        verify(mailer).send(any(MailMessage.class));
    }

    @Test
    void nothingIsSentOutsideTheRollAfterVotingOrOverTheLimits() {
        service.sendCodeByEmail(PROCESS_ID, "otra@verivoto.test");

        when(roll.findParticipation(entryId)).thenReturn(new Participation(entryId, true, LocalDate.of(2026, 12, 8)));
        service.sendCodeByEmail(PROCESS_ID, EMAIL);

        when(roll.findParticipation(entryId)).thenReturn(Participation.notVoted(entryId));
        when(roll.lockCredential(entryId)).thenReturn(AccessCredential.empty(entryId)
                .withNewCode("previous", AccessPolicy.DEFAULT, NOW.minusSeconds(10)));
        service.sendCodeByEmail(PROCESS_ID, EMAIL); // one code every 60 s

        verify(mailer, never()).send(any());
        verify(roll, never()).save(any(AccessCredential.class));
    }

    @Test
    void nothingIsSentWhileTheProcessIsNotOpen() {
        process(ProcessStatus.SCHEDULED);
        service.sendCodeByEmail(PROCESS_ID, EMAIL);
        verify(mailer, never()).send(any());
    }

    @Test
    void theRightCodeGivesAVotingTokenAndIsSingleUse() {
        codeSent();

        AccessGranted access = service.verifyCodeByEmail(PROCESS_ID, " p01@verivoto.test", "123456");

        assertEquals("synthetic-voting-token", access.votingToken());
        assertFalse(access.hasVoted());
        ArgumentCaptor<AccessCredential> saved = ArgumentCaptor.forClass(AccessCredential.class);
        verify(roll).save(saved.capture());
        assertNull(saved.getValue().otpHash());
        verify(tokens).save(any(VotingToken.class));
    }

    @Test
    void aPersonWhoVotedOnlyLearnsItAfterTheRightCode() {
        codeSent();
        when(roll.findParticipation(entryId)).thenReturn(new Participation(entryId, true, LocalDate.of(2026, 12, 8)));

        AccessGranted access = service.verifyCodeByEmail(PROCESS_ID, EMAIL, "123456");

        assertTrue(access.hasVoted());
        assertNull(access.votingToken());
    }

    @Test
    void everyFailureIsTheSameRejection() {
        // Email outside the roll
        assertThrows(ShareCodeRejectedException.class,
                () -> service.verifyCodeByEmail(PROCESS_ID, "otra@verivoto.test", "123456"));
        // No code sent yet
        assertThrows(ShareCodeRejectedException.class, () -> service.verifyCodeByEmail(PROCESS_ID, EMAIL, "123456"));
        // Wrong code: counted as a failed attempt, without saying how many are left
        codeSent();
        assertThrows(ShareCodeRejectedException.class, () -> service.verifyCodeByEmail(PROCESS_ID, EMAIL, "654321"));
        ArgumentCaptor<AccessCredential> saved = ArgumentCaptor.forClass(AccessCredential.class);
        verify(roll).save(saved.capture());
        assertEquals(1, saved.getValue().failedAttempts());
        verify(tokens, never()).save(any(VotingToken.class));
    }

    @Test
    void lockedAccessIsTheSameRejection() {
        AccessCredential credential = AccessCredential.empty(entryId)
                .withNewCode("hash:" + entryId + ":123456", AccessPolicy.DEFAULT, NOW.minusSeconds(30));
        for (int i = 0; i < AccessPolicy.DEFAULT.maxFailedAttempts(); i++) {
            credential = credential.withFailedAttempt(AccessPolicy.DEFAULT, NOW);
        }
        when(roll.lockCredential(entryId)).thenReturn(credential);

        assertThrows(ShareCodeRejectedException.class, () -> service.verifyCodeByEmail(PROCESS_ID, EMAIL, "123456"));
        verify(tokens, never()).save(any(VotingToken.class));
    }

    @Test
    void aClosedProcessSaysSoForAnyEmail() {
        process(ProcessStatus.CLOSED);
        assertThrows(ProcessNotOpenException.class,
                () -> service.verifyCodeByEmail(PROCESS_ID, "otra@verivoto.test", "123456"));
        verify(roll, never()).findEntryByEmail(eq(PROCESS_ID), anyString());
    }

    private void codeSent() {
        when(roll.lockCredential(entryId)).thenReturn(AccessCredential.empty(entryId)
                .withNewCode("hash:" + entryId + ":123456", AccessPolicy.DEFAULT, NOW.minusSeconds(30)));
    }

    private void process(ProcessStatus status) {
        when(snapshots.find(PROCESS_ID)).thenReturn(Optional.of(new ProcessSnapshot(PROCESS_ID, "org-test",
                Map.of(Language.ES, "Proceso sintético"), status, NOW.minusSeconds(3600), NOW.plusSeconds(3600),
                Language.ES, ResultsVisibility.CENSUS_ONLY, VoterAuthentication.EMAIL_CODE)));
    }
}
