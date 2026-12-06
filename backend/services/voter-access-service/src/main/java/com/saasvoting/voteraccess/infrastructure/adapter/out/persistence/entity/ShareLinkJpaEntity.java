package com.saasvoting.voteraccess.infrastructure.adapter.out.persistence.entity;

import com.saasvoting.voteraccess.domain.model.ShareLink;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** IMP-91: table {@code share_links} (V5). */
@Entity
@Table(name = "share_links")
public class ShareLinkJpaEntity {

    @Id
    @Column(name = "process_id", nullable = false, updatable = false)
    private long processId;

    @Column(name = "share_id", length = 32, nullable = false, updatable = false, unique = true)
    private String shareId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ShareLinkJpaEntity() {
        // Required by JPA.
    }

    public static ShareLinkJpaEntity create(ShareLink link) {
        ShareLinkJpaEntity entity = new ShareLinkJpaEntity();
        entity.processId = link.processId();
        entity.shareId = link.shareId();
        entity.createdAt = link.createdAt();
        return entity;
    }

    public ShareLink toDomain() {
        return new ShareLink(processId, shareId, createdAt);
    }
}
