package com.saasvoting.voteraccess.application.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.saasvoting.voteraccess.application.port.in.VoterAccessUseCase;
import com.saasvoting.voteraccess.application.port.in.VoterAccessUseCase.AccessGranted;
import com.saasvoting.voteraccess.application.port.out.NotificationRepository;
import com.saasvoting.voteraccess.application.port.out.RollRepository;
import com.saasvoting.voteraccess.application.port.out.SecretGenerator;
import com.saasvoting.voteraccess.application.port.out.ShareLinkRepository;
import com.saasvoting.voteraccess.application.port.out.SnapshotRepository;
import com.saasvoting.voteraccess.application.port.out.UnitOfWork;
import com.saasvoting.voteraccess.domain.model.AccessPolicy;
import com.saasvoting.voteraccess.domain.model.Language;
import com.saasvoting.voteraccess.domain.model.Notification;
import com.saasvoting.voteraccess.domain.model.NotificationType;
import com.saasvoting.voteraccess.domain.model.Participation;
import com.saasvoting.voteraccess.domain.model.ProcessNotOpenException;
import com.saasvoting.voteraccess.domain.model.ProcessSnapshot;
import com.saasvoting.voteraccess.domain.model.ProcessStatus;
import com.saasvoting.voteraccess.domain.model.ResultsVisibility;
import com.saasvoting.voteraccess.domain.model.RollEntry;
import com.saasvoting.voteraccess.domain.model.ShareLink;
import com.saasvoting.voteraccess.domain.model.ShareCodeRejectedException;
import com.saasvoting.voteraccess.domain.model.ShareLinkNotFoundException;
import com.saasvoting.voteraccess.domain.model.SnapshotNotFoundException;
import com.saasvoting.voteraccess.domain.model.VoterAuthentication;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * IMP-91 (D-70): general link of a process. Only a person of the roll who has not voted, while voting has not finished
 * and without an email with the link already on the way, gets a LINK_REQUEST; the caller never learns which case it
 * was (the method returns the same in all of them). Synthetic data only.
 */
class ShareLinkServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-10T10:00:00Z");
    private static final long PROCESS = 31L;
    private static final String SHARE = "share-sintetico";
    private static final RollEntry ENTRY = new RollEntry(UUID.randomUUID(), PROCESS, 5L, "Persona Sintética",
            "persona@verivoto.test", Language.ES);

    private final ShareLinkRepository links = mock(ShareLinkRepository.class);
    private final SnapshotRepository snapshots = mock(SnapshotRepository.class);
    private final RollRepository roll = mock(RollRepository.class);
    private final NotificationRepository notifications = mock(NotificationRepository.class);
    private final SecretGenerator secrets = mock(SecretGenerator.class);
    private final UnitOfWork unitOfWork = mock(UnitOfWork.class);
    private final VoterAccessUseCase access = mock(VoterAccessUseCase.class);
    /** Runs at once, so the tests can check what was asked of voter access. */
    private final List<Runnable> background = new ArrayList<>();
    private final ShareLinkService service = new ShareLinkService(links, snapshots, roll, notifications, secrets,
            unitOfWork, Clock.fixed(NOW, ZoneOffset.UTC), access, AccessPolicy.DEFAULT, background::add);

    @BeforeEach
    void setUp() {
        when(unitOfWork.inTransaction(any())).thenAnswer(invocation -> ((Supplier<?>) invocation.getArgument(0)).get());
        when(links.findByShareId(SHARE)).thenReturn(Optional.of(new ShareLink(PROCESS, SHARE, NOW)));
        process(ProcessStatus.OPEN);
        when(roll.findEntryByEmail(PROCESS, "persona@verivoto.test")).thenReturn(Optional.of(ENTRY));
        when(roll.findParticipation(ENTRY.id())).thenReturn(new Participation(ENTRY.id(), false, null));
    }

    @Test
    void personOfTheRollGetsTheirLinkByEmail() {
        service.requestLink(SHARE, "  Persona@VeriVoto.test ");

        ArgumentCaptor<Notification> sent = ArgumentCaptor.forClass(Notification.class);
        verify(notifications).save(sent.capture());
        assertEquals(NotificationType.LINK_REQUEST, sent.getValue().type());
        assertEquals(ENTRY.id(), sent.getValue().rollEntryId());
    }

    @Test
    void nothingIsQueuedForAnEmailOutsideTheRoll() {
        service.requestLink(SHARE, "otra@verivoto.test");
        verify(notifications, never()).save(any());
    }

    @Test
    void nothingIsQueuedIfThePersonHasVoted() {
        when(roll.findParticipation(ENTRY.id())).thenReturn(new Participation(ENTRY.id(), true, LocalDate.of(2026, 12, 10)));
        service.requestLink(SHARE, "persona@verivoto.test");
        verify(notifications, never()).save(any());
    }

    @Test
    void repeatedRequestsSendOneEmail() {
        when(notifications.linkEmailInProgress(ENTRY.id(), NOW.minus(ShareLinkService.REQUEST_INTERVAL))).thenReturn(true);
        service.requestLink(SHARE, "persona@verivoto.test");
        verify(notifications, never()).save(any());
    }

    @Test
    void nothingIsQueuedOnceVotingIsOver() {
        process(ProcessStatus.TALLIED);
        service.requestLink(SHARE, "persona@verivoto.test");
        verify(roll, never()).findEntryByEmail(anyLong(), anyString());
        verify(notifications, never()).save(any());
    }

    @Test
    void unknownShareLinkIsNotFound() {
        assertThrows(ShareLinkNotFoundException.class, () -> service.requestLink("no-existe", "persona@verivoto.test"));
    }

    @Test
    void administratorGetsTheSameLinkEveryTimeAndOnlyInTheirOrganization() {
        when(links.findByProcess(PROCESS)).thenReturn(Optional.empty(), Optional.of(new ShareLink(PROCESS, "nuevo", NOW)));
        when(secrets.newShareId()).thenReturn("nuevo");

        assertEquals("nuevo", service.shareLink("org-test", PROCESS).shareId());
        assertEquals("nuevo", service.shareLink("org-test", PROCESS).shareId());
        verify(links).save(any(ShareLink.class));
        assertThrows(SnapshotNotFoundException.class, () -> service.shareLink("otra-org", PROCESS));
    }

    @Test
    void codeRequestAnswersTheSameAndLooksTheEmailUpAfterwards() {
        ShareLinkService.CodeRequested inRoll = service.requestCode(SHARE, "  Persona@VeriVoto.test ");
        ShareLinkService.CodeRequested outside = service.requestCode(SHARE, "otra@verivoto.test");

        assertEquals(inRoll, outside);
        assertEquals(NOW.plus(AccessPolicy.DEFAULT.codeValidity()), inRoll.expiresAt());
        assertEquals(NOW.plus(AccessPolicy.DEFAULT.resendDelay()), inRoll.resendAvailableAt());
        // Nothing about the roll is read while answering (IMP-93): the lookup runs in the background.
        verify(roll, never()).findEntryByEmail(anyLong(), anyString());
        verifyNoInteractions(access);
        background.forEach(Runnable::run);
        verify(access).sendCodeByEmail(PROCESS, "persona@verivoto.test");
        verify(access).sendCodeByEmail(PROCESS, "otra@verivoto.test");
    }

    @Test
    void codeFromTheGeneralLinkOnlyWhileOpen() {
        process(ProcessStatus.SCHEDULED);
        assertThrows(ProcessNotOpenException.class, () -> service.requestCode(SHARE, "persona@verivoto.test"));
        assertThrows(ProcessNotOpenException.class,
                () -> service.verifyCode(SHARE, "persona@verivoto.test", "123456"));
        assertEquals(0, background.size());
    }

    @Test
    void codeFromTheGeneralLinkOnlyWithTheEmailCode() {
        when(snapshots.find(PROCESS)).thenReturn(Optional.of(new ProcessSnapshot(PROCESS, "org-test",
                Map.of(Language.ES, "Proceso sintético"), ProcessStatus.OPEN, NOW.minusSeconds(3600),
                NOW.plusSeconds(3600), Language.ES, ResultsVisibility.CENSUS_ONLY,
                VoterAuthentication.INSTITUTIONAL_SSO)));
        assertThrows(ShareCodeRejectedException.class, () -> service.requestCode(SHARE, "persona@verivoto.test"));
    }

    @Test
    void verifyingTheCodeGoesToVoterAccessForTheProcessOfTheLink() {
        AccessGranted granted = AccessGranted.toVote("token-sintetico", NOW.plusSeconds(900));
        when(access.verifyCodeByEmail(PROCESS, "persona@verivoto.test", "123456")).thenReturn(granted);

        assertEquals(granted, service.verifyCode(SHARE, "persona@verivoto.test", "123456"));
        assertThrows(ShareLinkNotFoundException.class, () -> service.verifyCode("no-existe", "x@verivoto.test", "1"));
        verify(access, never()).verifyCodeByEmail(eq(99L), anyString(), anyString());
    }

    private void process(ProcessStatus status) {
        when(snapshots.find(PROCESS)).thenReturn(Optional.of(new ProcessSnapshot(PROCESS, "org-test",
                Map.of(Language.ES, "Proceso sintético"), status, NOW.minusSeconds(3600), NOW.plusSeconds(3600),
                Language.ES, ResultsVisibility.CENSUS_ONLY, VoterAuthentication.EMAIL_CODE)));
    }
}
