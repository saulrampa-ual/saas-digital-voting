package com.saasvoting.election.application.port.in;

import com.saasvoting.election.domain.model.Caller;
import com.saasvoting.election.domain.model.ImportRow;
import com.saasvoting.election.domain.model.ImportSummary;

import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * RF-03 (IMP-87): a new census with a short list of voters written in the process wizard. All or nothing: with any
 * invalid or repeated row nothing is stored and {@code census} is empty.
 */
public interface CreateCensusFromListUseCase {

    Result createFromList(Caller caller, String name, List<ImportRow> rows);

    record Result(Optional<CensusView> census, ImportSummary summary) {
        public Result {
            Objects.requireNonNull(census, "census must not be null");
            Objects.requireNonNull(summary, "summary must not be null");
        }
    }
}
