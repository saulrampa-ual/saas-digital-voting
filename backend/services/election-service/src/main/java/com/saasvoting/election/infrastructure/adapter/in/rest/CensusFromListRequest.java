package com.saasvoting.election.infrastructure.adapter.in.rest;

import com.saasvoting.election.domain.model.ImportRow;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.stream.IntStream;

/** Body of {@code POST /api/v1/censuses/from-list} (IMP-87). Each entry is checked by the domain, like an import line. */
public record CensusFromListRequest(
        @NotBlank @Size(max = 100) String name,
        @NotEmpty @Size(max = 500) List<@NotNull Entry> voters) {

    public record Entry(String email, String fullName) {
    }

    /** Line = position in the list, starting at 1; no phone or institutional id; empty language means Spanish. */
    List<ImportRow> toRows() {
        return IntStream.range(0, voters.size())
                .mapToObj(i -> new ImportRow(i + 1, voters.get(i).fullName(), voters.get(i).email(), null, null, null))
                .toList();
    }
}
