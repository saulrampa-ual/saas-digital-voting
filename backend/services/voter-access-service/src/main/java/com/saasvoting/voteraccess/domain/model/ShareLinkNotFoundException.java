package com.saasvoting.voteraccess.domain.model;

/** IMP-91: the general link does not exist. */
public class ShareLinkNotFoundException extends DomainException {

    public ShareLinkNotFoundException() {
        super("Share link not found");
    }
}
