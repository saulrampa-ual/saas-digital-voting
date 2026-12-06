package com.saasvoting.voteraccess.application.port.out;

import com.saasvoting.voteraccess.domain.model.ShareLink;

import java.util.Optional;

/** IMP-91: general links of the processes, one per process. */
public interface ShareLinkRepository {

    Optional<ShareLink> findByProcess(long processId);

    Optional<ShareLink> findByShareId(String shareId);

    void save(ShareLink link);
}
