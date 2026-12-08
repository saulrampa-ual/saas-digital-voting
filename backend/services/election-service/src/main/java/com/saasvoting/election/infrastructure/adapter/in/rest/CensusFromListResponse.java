package com.saasvoting.election.infrastructure.adapter.in.rest;

import com.saasvoting.election.application.port.in.CreateCensusFromListUseCase;

/** {@code CensusFromListResult} of the contract (IMP-87). {@code census} is null when nothing was stored. */
public record CensusFromListResponse(boolean applied, CensusResponse census, ImportSummaryResponse summary) {

    static CensusFromListResponse fromDomain(CreateCensusFromListUseCase.Result result) {
        return new CensusFromListResponse(
                result.summary().applied(),
                result.census().map(CensusResponse::fromView).orElse(null),
                ImportSummaryResponse.fromDomain(result.summary()));
    }
}
