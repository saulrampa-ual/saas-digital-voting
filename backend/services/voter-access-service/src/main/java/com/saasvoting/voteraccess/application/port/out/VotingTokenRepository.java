package com.saasvoting.voteraccess.application.port.out;

import com.saasvoting.voteraccess.domain.model.VotingToken;

import java.util.Optional;
import java.util.UUID;

public interface VotingTokenRepository {

    void save(VotingToken token);

    /** Reads and locks the token until the end of the transaction. */
    Optional<VotingToken> lockByHash(String tokenHash);

    /** Marks every ISSUED token of the voter as REVOKED, so only the newest one is valid. */
    void revokeIssued(UUID rollEntryId);

    /**
     * RNF-11 (07/12/2026): once the result is published, deletes the voting tokens of the process and the time of the
     * last code sent to its voters. Both kept the order in which people voted, which could be matched to the order of
     * the urn. Participation (who voted and on which day) stays.
     */
    void forgetVotingTrail(long processId);
}
