package com.saasvoting.voteraccess.domain.model;

/**
 * IMP-93 (D-74): the code typed on the general link was not accepted. One single answer for every cause (email not
 * in the roll, no code, wrong or expired code, access locked), so it never reveals who is in the roll.
 */
public class ShareCodeRejectedException extends DomainException {

    public ShareCodeRejectedException() {
        super("Share code rejected");
    }
}
