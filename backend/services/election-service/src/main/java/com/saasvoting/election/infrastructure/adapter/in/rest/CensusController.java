package com.saasvoting.election.infrastructure.adapter.in.rest;

import com.saasvoting.election.application.port.in.CreateCensusFromListUseCase;
import com.saasvoting.election.application.port.in.ImportVotersUseCase;
import com.saasvoting.election.application.port.in.ManageCensusesUseCase;
import com.saasvoting.election.application.port.in.ManageVotersUseCase;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.saasvoting.election.domain.model.ImportRow;
import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

/** RF-03. Contract: {@code openapi/election-service.yaml}. */
@RestController
@RequestMapping("/api/v1/censuses")
public class CensusController {

    private final ManageCensusesUseCase censuses;
    private final ManageVotersUseCase voters;
    private final ImportVotersUseCase imports;
    private final CreateCensusFromListUseCase fromList;
    private final AdminActionRecorder actions;

    public CensusController(ManageCensusesUseCase censuses, ManageVotersUseCase voters, ImportVotersUseCase imports,
            CreateCensusFromListUseCase fromList, AdminActionRecorder actions) {
        this.fromList = Objects.requireNonNull(fromList, "fromList must not be null");
        this.actions = Objects.requireNonNull(actions, "actions must not be null");
        this.censuses = Objects.requireNonNull(censuses, "censuses must not be null");
        this.voters = Objects.requireNonNull(voters, "voters must not be null");
        this.imports = Objects.requireNonNull(imports, "imports must not be null");
    }

    @GetMapping
    public List<CensusResponse> list(@AuthenticationPrincipal Jwt jwt) {
        return censuses.list(CallerResolver.from(jwt)).stream().map(CensusResponse::fromView).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CensusResponse create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CensusRequest request) {
        CensusResponse census = CensusResponse.fromView(censuses.create(CallerResolver.from(jwt), request.name()));
        actions.record(jwt, "CENSUS_CREATED", "CENSUS", census.id(), census.name(), null, null);
        return census;
    }

    /** IMP-87: census written as a list in the process wizard; all or nothing. */
    @PostMapping("/from-list")
    public CensusFromListResponse createFromList(
            @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CensusFromListRequest request) {
        CensusFromListResponse result = CensusFromListResponse.fromDomain(
                fromList.createFromList(CallerResolver.from(jwt), request.name(), request.toRows()));
        if (result.applied()) {
            actions.record(jwt, "CENSUS_CREATED", "CENSUS", result.census().id(), result.census().name(), null, null);
            actions.record(jwt, "VOTERS_IMPORTED", "CENSUS", result.census().id(), result.census().name(),
                    String.valueOf(result.summary().toCreate()), null);
        }
        return result;
    }

    @GetMapping("/{censusId}")
    public CensusResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable long censusId) {
        return CensusResponse.fromView(censuses.get(CallerResolver.from(jwt), censusId));
    }

    @GetMapping("/{censusId}/voters")
    public VoterPageResponse listVoters(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable long censusId,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String search) {
        Paging paging = Paging.of(page, size);
        return VoterPageResponse.fromDomain(
                voters.list(CallerResolver.from(jwt), censusId, search, paging.page(), paging.size()));
    }

    @PostMapping("/{censusId}/voters")
    public ResponseEntity<VoterResponse> addVoter(
            @AuthenticationPrincipal Jwt jwt, @PathVariable long censusId, @Valid @RequestBody VoterRequest request) {
        VoterResponse voter = VoterResponse.fromDomain(voters.add(CallerResolver.from(jwt), censusId, request.toDomain()));
        recordVoter(jwt, "VOTER_ADDED", censusId, voter.id());
        return ResponseEntity.created(URI.create("/api/v1/censuses/" + censusId + "/voters/" + voter.id())).body(voter);
    }

    @PutMapping("/{censusId}/voters/{voterId}")
    public VoterResponse updateVoter(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable long censusId,
            @PathVariable long voterId,
            @Valid @RequestBody VoterRequest request) {
        VoterResponse voter = VoterResponse.fromDomain(
                voters.update(CallerResolver.from(jwt), censusId, voterId, request.toDomain()));
        recordVoter(jwt, "VOTER_UPDATED", censusId, voterId);
        return voter;
    }

    @DeleteMapping("/{censusId}/voters/{voterId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeVoter(@AuthenticationPrincipal Jwt jwt, @PathVariable long censusId, @PathVariable long voterId) {
        voters.remove(CallerResolver.from(jwt), censusId, voterId);
        recordVoter(jwt, "VOTER_REMOVED", censusId, voterId);
    }

    @PostMapping(path = "/{censusId}/imports", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ImportSummaryResponse importVoters(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable long censusId,
            @RequestPart("file") MultipartFile file,
            @RequestParam(defaultValue = "true") boolean dryRun,
            @RequestParam(defaultValue = "false") boolean discardInvalidLines) throws IOException {
        List<ImportRow> rows;
        try (InputStream input = new BufferedInputStream(file.getInputStream())) {
            rows = isXlsx(file.getOriginalFilename(), input)
                    ? VoterXlsxReader.read(input)
                    : VoterCsvReader.read(new InputStreamReader(input, StandardCharsets.UTF_8));
        }
        ImportSummaryResponse summary = ImportSummaryResponse.fromDomain(imports.importVoters(
                CallerResolver.from(jwt), censusId, rows, dryRun, discardInvalidLines));
        if (summary.applied()) {
            actions.record(jwt, "VOTERS_IMPORTED", "CENSUS", censusId, censusName(jwt, censusId),
                    String.valueOf(summary.toCreate()), null);
        }
        return summary;
    }

    /** An .xlsx is a ZIP: it is recognised by its name or by the ZIP signature «PK\3\4», whatever its name. */
    private static boolean isXlsx(String fileName, InputStream input) throws IOException {
        if (fileName != null && fileName.toLowerCase(Locale.ROOT).endsWith(".xlsx")) {
            return true;
        }
        input.mark(4);
        byte[] signature = input.readNBytes(4);
        input.reset();
        return signature.length == 4 && signature[0] == 'P' && signature[1] == 'K' && signature[2] == 3 && signature[3] == 4;
    }

    /** A voter is identified only by its id; the label is the census, never personal data (RF-19, RNF-16). */
    private void recordVoter(Jwt jwt, String action, long censusId, long voterId) {
        actions.record(jwt, action, "VOTER", voterId, censusName(jwt, censusId), null, null);
    }

    private String censusName(Jwt jwt, long censusId) {
        return censuses.get(CallerResolver.from(jwt), censusId).census().name();
    }
}
