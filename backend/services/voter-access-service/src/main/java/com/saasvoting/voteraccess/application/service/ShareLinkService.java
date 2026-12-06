package com.saasvoting.voteraccess.application.service;

import com.saasvoting.voteraccess.application.port.in.ShareLinkUseCase;
import com.saasvoting.voteraccess.application.port.out.NotificationRepository;
import com.saasvoting.voteraccess.application.port.out.RollRepository;
import com.saasvoting.voteraccess.application.port.out.SecretGenerator;
import com.saasvoting.voteraccess.application.port.out.ShareLinkRepository;
import com.saasvoting.voteraccess.application.port.out.SnapshotRepository;
import com.saasvoting.voteraccess.application.port.out.UnitOfWork;
import com.saasvoting.voteraccess.domain.model.Notification;
import com.saasvoting.voteraccess.domain.model.NotificationType;
import com.saasvoting.voteraccess.domain.model.ProcessSnapshot;
import com.saasvoting.voteraccess.domain.model.ProcessStatus;
import com.saasvoting.voteraccess.domain.model.RollEntry;
import com.saasvoting.voteraccess.domain.model.ShareLink;
import com.saasvoting.voteraccess.domain.model.ShareLinkNotFoundException;
import com.saasvoting.voteraccess.domain.model.SnapshotNotFoundException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;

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

    public ShareLinkService(ShareLinkRepository links, SnapshotRepository snapshots, RollRepository roll,
            NotificationRepository notifications, SecretGenerator secrets, UnitOfWork unitOfWork, Clock clock) {
        this.links = Objects.requireNonNull(links, "links must not be null");
        this.snapshots = Objects.requireNonNull(snapshots, "snapshots must not be null");
        this.roll = Objects.requireNonNull(roll, "roll must not be null");
        this.notifications = Objects.requireNonNull(notifications, "notifications must not be null");
        this.secrets = Objects.requireNonNull(secrets, "secrets must not be null");
        this.unitOfWork = Objects.requireNonNull(unitOfWork, "unitOfWork must not be null");
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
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
