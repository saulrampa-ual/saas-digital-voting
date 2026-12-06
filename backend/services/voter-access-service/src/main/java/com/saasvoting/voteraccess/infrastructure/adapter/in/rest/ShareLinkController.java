package com.saasvoting.voteraccess.infrastructure.adapter.in.rest;

import com.saasvoting.voteraccess.application.port.in.ShareLinkUseCase;
import com.saasvoting.voteraccess.domain.model.ProcessSnapshot;
import com.saasvoting.voteraccess.domain.model.ShareLink;
import com.saasvoting.voteraccess.domain.model.SnapshotNotFoundException;
import com.saasvoting.voteraccess.infrastructure.config.AccessProperties;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

/**
 * IMP-91 (D-70): general link of a process. The ADMIN gets it (role checked by the security filter); anyone with it
 * sees the title and dates and can ask for their personal link, which only arrives by email. The email goes in the
 * body, never in the URL (it would end up in access logs).
 */
@RestController
public class ShareLinkController {

    public record ShareLinkResponse(long processId, String shareId, String url) {
    }

    public record SharedProcessResponse(Map<String, String> title, String status, Instant opensAt, Instant closesAt,
            String defaultLanguage) {
    }

    public record LinkRequest(@NotNull @Size(max = 254) String email) {
    }

    private final ShareLinkUseCase links;
    private final String publicBaseUrl;

    public ShareLinkController(ShareLinkUseCase links, AccessProperties properties) {
        this.links = Objects.requireNonNull(links, "links must not be null");
        this.publicBaseUrl = Objects.requireNonNull(properties, "properties must not be null").publicBaseUrl();
    }

    @GetMapping("/api/v1/voter-access/processes/{processId}/share-link")
    public ShareLinkResponse shareLink(@AuthenticationPrincipal Jwt jwt, @PathVariable long processId) {
        String organizationId = jwt == null ? null : jwt.getClaimAsString("organization_id");
        if (organizationId == null || organizationId.isBlank()) {
            throw new SnapshotNotFoundException(processId);
        }
        ShareLink link = links.shareLink(organizationId, processId);
        return new ShareLinkResponse(link.processId(), link.shareId(), url(link.shareId()));
    }

    @GetMapping("/api/v1/voter-access/share/{shareId}")
    public SharedProcessResponse sharedProcess(@PathVariable String shareId) {
        ProcessSnapshot process = links.sharedProcess(shareId);
        Map<String, String> title = new LinkedHashMap<>();
        process.title().forEach((language, text) -> title.put(language.code(), text));
        return new SharedProcessResponse(title, process.status().name(), process.opensAt(), process.closesAt(),
                process.defaultLanguage().code());
    }

    @PostMapping("/api/v1/voter-access/share/{shareId}/link-requests")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void requestLink(@PathVariable String shareId, @Valid @RequestBody LinkRequest request) {
        links.requestLink(shareId, request.email());
    }

    private String url(String shareId) {
        String base = publicBaseUrl.endsWith("/") ? publicBaseUrl.substring(0, publicBaseUrl.length() - 1) : publicBaseUrl;
        return base + "/votar/p/" + shareId;
    }
}
