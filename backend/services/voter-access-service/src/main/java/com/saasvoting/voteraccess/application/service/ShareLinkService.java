package com.saasvoting.voteraccess.application.service;

import com.saasvoting.voteraccess.application.port.in.ShareLinkUseCase;
import com.saasvoting.voteraccess.application.port.in.VoterAccessUseCase;
import com.saasvoting.voteraccess.application.port.in.VoterAccessUseCase.AccessGranted;
import com.saasvoting.voteraccess.application.port.out.NotificationRepository;
import com.saasvoting.voteraccess.application.port.out.RollRepository;
import com.saasvoting.voteraccess.application.port.out.SecretGenerator;
import com.saasvoting.voteraccess.application.port.out.ShareLinkRepository;
import com.saasvoting.voteraccess.application.port.out.SnapshotRepository;
import com.saasvoting.voteraccess.application.port.out.UnitOfWork;
import com.saasvoting.voteraccess.domain.model.AccessPolicy;
import com.saasvoting.voteraccess.domain.model.Notification;
import com.saasvoting.voteraccess.domain.model.NotificationType;
import com.saasvoting.voteraccess.domain.model.ProcessSnapshot;
import com.saasvoting.voteraccess.domain.model.ProcessStatus;
import com.saasvoting.voteraccess.domain.model.RollEntry;
import com.saasvoting.voteraccess.domain.model.ShareLink;
import com.saasvoting.voteraccess.domain.model.ShareLinkNotFoundException;
import com.saasvoting.voteraccess.domain.model.ProcessNotOpenException;
import com.saasvoting.voteraccess.domain.model.ShareCodeRejectedException;
import com.saasvoting.voteraccess.domain.model.VoterAuthentication;
import com.saasvoting.voteraccess.domain.model.SnapshotNotFoundException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.Executor;

/**
 * IMP-91 (D-70). The general link carries nothing personal: the person writes their email and, if it is in the roll,
 * the personal link arrives in that mailbox (a LINK_REQUEST sent by {@link InvitationService}, which generates a new
 * link and so invalidates the previous one, RI-12). The answer never says whether the email is in the roll, whether
 * the person has voted or whether an email was queued, and nothing is sent synchronously (no difference in time).
 */
public final class ShareLinkService implements ShareLinkUseCase {

    /** One email with the link per person in this time at most, whatever the number of requests. */
    static final Duration REQUEST_INTERVAL = Duration.ofMinutes(2);

    private final ShareLinkRepository links;
    private final SnapshotRepository snapshots;
    private final RollRepository roll;
    private final NotificationRepository notifications;
    private final SecretGenerator secrets;
    private final UnitOfWork unitOfWork;
    private final Clock clock;
    private final VoterAccessUseCase access;
    private final AccessPolicy policy;
    private final Executor background;

    /**
     * @param access     IMP-93: sends and checks the code of the general link, as for the personal link
     * @param background IMP-93: where the email is looked up and the code sent, after the public answer
     */
    public ShareLinkService(ShareLinkRepository links, SnapshotRepository snapshots, RollRepository roll,
            NotificationRepository notifications, SecretGenerator secrets, UnitOfWork unitOfWork, Clock clock,
            VoterAccessUseCase access, AccessPolicy policy, Executor background) {
        this.links = Objects.requireNonNull(links, "links must not be null");
        this.snapshots = Objects.requireNonNull(snapshots, "snapshots must not be null");
        this.roll = Objects.requireNonNull(roll, "roll must not be null");
        this.notifications = Objects.requireNonNull(notifications, "notifications must not be null");
        this.secrets = Objects.requireNonNull(secrets, "secrets must not be null");
        this.unitOfWork = Objects.requireNonNull(unitOfWork, "unitOfWork must not be null");
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
        this.access = Objects.requireNonNull(access, "access must not be null");
        this.policy = Objects.requireNonNull(policy, "policy must not be null");
        this.background = Objects.requireNonNull(background, "background must not be null");
    }

    @Override
    public ShareLink shareLink(String organizationId, long processId) {
        return unitOfWork.inTransaction(() -> {
            snapshots.find(processId)
                    .filter(found -> found.organizationId().equals(organizationId))
                    .orElseThrow(() -> new SnapshotNotFoundException(processId));
            return links.findByProcess(processId).orElseGet(() -> {
                ShareLink created = new ShareLink(processId, secrets.newShareId(), clock.instant());
                links.save(created);
                return created;
            });
        });
    }

    @Override
    public ProcessSnapshot sharedProcess(String shareId) {
        return process(shareId).orElseThrow(ShareLinkNotFoundException::new);
    }

    @Override
    public void requestLink(String shareId, String email) {
        ProcessSnapshot process = process(shareId).orElseThrow(ShareLinkNotFoundException::new);
        String normalized = email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
        Instant now = clock.instant();
        if (normalized.isEmpty() || !acceptsRequests(process, now)) {
            return;
        }
        unitOfWork.inTransaction(() -> {
            Optional<RollEntry> entry = roll.findEntryByEmail(process.processId(), normalized);
            if (entry.isPresent()
                    && !roll.findParticipation(entry.get().id()).hasVoted()
                    && !notifications.linkEmailInProgress(entry.get().id(), now.minus(REQUEST_INTERVAL))) {
                notifications.save(Notification.pending(
                        process.processId(), entry.get().id(), NotificationType.LINK_REQUEST, now));
            }
            return null;
        });
    }

    @Override
    public CodeRequested requestCode(String shareId, String email) {
        ProcessSnapshot process = process(shareId).orElseThrow(ShareLinkNotFoundException::new);
        Instant now = clock.instant();
        requireCodeFromShare(process, now);
        long processId = process.processId();
        String normalized = email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
        if (!normalized.isEmpty()) {
            // After the answer: neither the answer nor its time depends on the roll. The executor logs a failure
            // without the email or the code (VoterAccessConfiguration).
            background.execute(() -> access.sendCodeByEmail(processId, normalized));
        }
        return new CodeRequested(now.plus(policy.codeValidity()), now.plus(policy.resendDelay()));
    }

    @Override
    public AccessGranted verifyCode(String shareId, String email, String code) {
        ProcessSnapshot process = process(shareId).orElseThrow(ShareLinkNotFoundException::new);
        requireCodeFromShare(process, clock.instant());
        return access.verifyCodeByEmail(process.processId(), email, code);
    }

    /** IMP-93: the code from the general link is only for an open process that uses the email code. */
    private static void requireCodeFromShare(ProcessSnapshot process, Instant now) {
        if (!process.isOpenAt(now)) {
            throw new ProcessNotOpenException(process.status() == ProcessStatus.OPEN
                    ? ProcessStatus.CLOSED
                    : process.status());
        }
        if (process.authentication() != VoterAuthentication.EMAIL_CODE) {
            throw new ShareCodeRejectedException();
        }
    }

    /** Before voting opens (the email says when) and while it is open; never once it is over. */
    private static boolean acceptsRequests(ProcessSnapshot process, Instant now) {
        return process.status() == ProcessStatus.SCHEDULED
                || (process.status() == ProcessStatus.OPEN && now.isBefore(process.closesAt()));
    }

    private Optional<ProcessSnapshot> process(String shareId) {
        if (shareId == null || shareId.isBlank()) {
            return Optional.empty();
        }
        return links.findByShareId(shareId).flatMap(link -> snapshots.find(link.processId()));
    }
}
