package com.blanketrun.service;

import com.blanketrun.dto.BundleClaimRequestDto;
import com.blanketrun.dto.BundleClaimResponseDto;
import com.blanketrun.dto.DeliveryProofDto;
import com.blanketrun.dto.FrontendShelterRequestDto;
import com.blanketrun.exception.ConflictException;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.exception.NotFoundException;
import com.blanketrun.exception.ValidationException;
import com.blanketrun.model.Bundle;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.repository.FrontendRequestRepository;
import com.blanketrun.repository.IdempotencyRepository;
import com.blanketrun.util.JsonUtil;
import com.blanketrun.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;

import java.time.Clock;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public class BundleService {
    private final BundleRepository bundleRepository;
    private final FrontendRequestRepository requestRepository;
    private final IdempotencyRepository idempotencyRepository;
    private final AuditService auditService;
    private final Clock clock;
    private final long claimTtlMs;

    public BundleService(
            BundleRepository bundleRepository,
            FrontendRequestRepository requestRepository,
            IdempotencyRepository idempotencyRepository,
            AuditService auditService,
            Clock clock,
            long claimTtlSeconds) {
        this.bundleRepository = bundleRepository;
        this.requestRepository = requestRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.auditService = auditService;
        this.clock = clock;
        this.claimTtlMs = claimTtlSeconds * 1000L;
    }

    public List<Bundle> listBundles() {
        long nowMs = clock.instant().toEpochMilli();
        List<Bundle> bundles = bundleRepository.findAll();
        boolean anyReleased = releaseExpiredHolds(bundles, nowMs);
        if (anyReleased) {
            bundles = bundleRepository.findAll();
        }
        Map<String, FrontendShelterRequestDto> requestMap = loadRequestMap();
        for (Bundle b : bundles) {
            enrich(b, requestMap);
        }
        return bundles;
    }

    public BundleClaimResponseDto claimBundle(String bundleId, BundleClaimRequestDto dto) {
        String validBundleId = Validator.requireNonBlank(bundleId, "id", 1, Validator.MAX_ID_LENGTH);
        String volunteerName = Validator.requireNonBlank(
                dto != null ? dto.getVolunteerName() : null,
                "volunteerName",
                Validator.MIN_VOLUNTEER_NAME_LENGTH,
                Validator.MAX_VOLUNTEER_NAME_LENGTH
        );
        String token = (dto != null && dto.getRequestToken() != null && !dto.getRequestToken().isBlank())
                ? dto.getRequestToken().trim()
                : UUID.randomUUID().toString();

        // Check idempotency cache first
        Optional<String> existingJson = idempotencyRepository.findPayload(token);
        if (existingJson.isPresent()) {
            try {
                return JsonUtil.fromJson(existingJson.get(), BundleClaimResponseDto.class);
            } catch (Exception ignored) {
                // Fall through if stored payload cannot be parsed
            }
        }

        long nowMs = clock.instant().toEpochMilli();
        long holdExpiresAtMs = nowMs + claimTtlMs;

        Bundle claimed;
        try {
            claimed = bundleRepository.claimBundleAtomic(validBundleId, volunteerName, nowMs, holdExpiresAtMs);
        } catch (ConditionalCheckFailedException ex) {
            Optional<String> concurrentIdempotent = idempotencyRepository.findPayload(token);
            if (concurrentIdempotent.isPresent()) {
                try {
                    return JsonUtil.fromJson(concurrentIdempotent.get(), BundleClaimResponseDto.class);
                } catch (Exception ignored) {
                }
            }
            Bundle current = bundleRepository.findById(validBundleId)
                    .orElseThrow(() -> new NotFoundException(ErrorCode.BUNDLE_NOT_FOUND, "Bundle not found"));
            String claimedBy = current.getVolunteerName() != null ? current.getVolunteerName() : "Another volunteer";
            throw new ConflictException(
                    ErrorCode.ALREADY_CLAIMED,
                    claimedBy + " just claimed this",
                    claimedBy
            );
        }

        enrich(claimed, loadRequestMap());
        BundleClaimResponseDto response = new BundleClaimResponseDto(
                claimed.getBundleId(),
                claimed.getVolunteerName(),
                claimed.getStatus(),
                claimed.getHoldExpiresAt(),
                claimed
        );

        idempotencyRepository.savePayload(token, JsonUtil.toJson(response), nowMs);

        auditService.record(
                "CLAIM",
                claimed.getVolunteerName(),
                String.format("Claimed %s (%d %s) for %s",
                        claimed.getBundleId(),
                        claimed.getQuantity() != null ? claimed.getQuantity() : 0,
                        claimed.getItemType(),
                        claimed.getShelterName() != null ? claimed.getShelterName() : "shelter"),
                claimed.getBundleId()
        );

        return response;
    }

    public Bundle confirmPickup(String bundleId) {
        String validBundleId = Validator.requireNonBlank(bundleId, "id", 1, Validator.MAX_ID_LENGTH);
        long nowMs = clock.instant().toEpochMilli();

        Bundle updated;
        try {
            updated = bundleRepository.markPickedUp(validBundleId, nowMs);
        } catch (ConditionalCheckFailedException ex) {
            Bundle current = bundleRepository.findById(validBundleId)
                    .orElseThrow(() -> new NotFoundException(ErrorCode.BUNDLE_NOT_FOUND, "Bundle not found"));
            throw new ConflictException(
                    ErrorCode.INVALID_STATE,
                    "Bundle cannot be picked up in status " + current.getStatus()
            );
        }

        enrich(updated, loadRequestMap());
        auditService.record(
                "PICKUP",
                updated.getVolunteerName() != null ? updated.getVolunteerName() : "Volunteer",
                String.format("Picked up %s from %s", updated.getBundleId(), updated.getCollectionPoint()),
                updated.getBundleId()
        );
        return updated;
    }

    public Bundle deliverBundle(String bundleId) {
        return deliverBundle(bundleId, null);
    }

    public Bundle deliverBundle(String bundleId, DeliveryProofDto proof) {
        String validBundleId = Validator.requireNonBlank(bundleId, "id", 1, Validator.MAX_ID_LENGTH);
        long nowMs = clock.instant().toEpochMilli();
        Map<String, Object> photoMap = toPhotoMap(proof, nowMs);

        Bundle updated;
        try {
            updated = bundleRepository.markDelivered(validBundleId, photoMap, nowMs);
        } catch (ConditionalCheckFailedException ex) {
            Bundle current = bundleRepository.findById(validBundleId)
                    .orElseThrow(() -> new NotFoundException(ErrorCode.BUNDLE_NOT_FOUND, "Bundle not found"));
            throw new ConflictException(
                    ErrorCode.INVALID_STATE,
                    "Bundle cannot be delivered in status " + current.getStatus()
            );
        }

        String shelterLabel = updated.getShelterName() != null ? updated.getShelterName() : "shelter";
        if (updated.getRequestId() != null && !updated.getRequestId().isBlank()) {
            try {
                FrontendShelterRequestDto req = requestRepository.incrementFulfilled(
                        updated.getRequestId(),
                        updated.getQuantity() != null ? updated.getQuantity() : 0,
                        nowMs
                );
                shelterLabel = req.getShelterName();
            } catch (ConditionalCheckFailedException ignored) {
                // Linked request might have been deleted externally
            }
        }

        enrich(updated, loadRequestMap());
        auditService.record(
                "DELIVERY",
                updated.getVolunteerName() != null ? updated.getVolunteerName() : "Volunteer",
                String.format("Delivered %d %s (%s) to %s%s",
                        updated.getQuantity() != null ? updated.getQuantity() : 0,
                        updated.getItemType(),
                        updated.getBundleId(),
                        shelterLabel,
                        photoMap != null ? " with photo proof" : ""),
                updated.getBundleId()
        );
        return updated;
    }

    public Bundle releaseBundle(String bundleId, String volunteerName) {
        String validBundleId = Validator.requireNonBlank(bundleId, "id", 1, Validator.MAX_ID_LENGTH);
        long nowMs = clock.instant().toEpochMilli();

        Bundle updated;
        try {
            updated = bundleRepository.releaseBundle(validBundleId, nowMs);
        } catch (ConditionalCheckFailedException ex) {
            Bundle current = bundleRepository.findById(validBundleId)
                    .orElseThrow(() -> new NotFoundException(ErrorCode.BUNDLE_NOT_FOUND, "Bundle not found"));
            throw new ConflictException(
                    ErrorCode.INVALID_STATE,
                    "Bundle cannot be released in status " + current.getStatus()
            );
        }

        enrich(updated, loadRequestMap());
        String actor = (volunteerName != null && !volunteerName.isBlank()) ? volunteerName.trim() : "Volunteer";
        auditService.record("RELEASE", actor, "Released hold on " + updated.getBundleId(), updated.getBundleId());
        return updated;
    }

    public Bundle uploadDeliveryProof(String bundleId, DeliveryProofDto proof) {
        String validBundleId = Validator.requireNonBlank(bundleId, "id", 1, Validator.MAX_ID_LENGTH);
        long nowMs = clock.instant().toEpochMilli();
        Map<String, Object> photoMap = toPhotoMap(proof, nowMs);
        if (photoMap == null) {
            throw new ValidationException("dataUrl is required for delivery proof.");
        }

        Bundle updated;
        try {
            updated = bundleRepository.saveDeliveryPhoto(validBundleId, photoMap, nowMs);
        } catch (ConditionalCheckFailedException ex) {
            throw new NotFoundException(ErrorCode.BUNDLE_NOT_FOUND, "Bundle not found");
        }

        enrich(updated, loadRequestMap());
        auditService.record(
                "PHOTO_PROOF",
                updated.getVolunteerName() != null ? updated.getVolunteerName() : "Volunteer",
                "Uploaded drop-off proof photo for " + updated.getBundleId(),
                updated.getBundleId()
        );
        return updated;
    }

    private static Map<String, Object> toPhotoMap(DeliveryProofDto proof, long nowMs) {
        if (proof == null || proof.getDataUrl() == null || proof.getDataUrl().isBlank()) {
            return null;
        }
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("dataUrl", proof.getDataUrl());
        map.put("fileName", proof.getFileName() != null && !proof.getFileName().isBlank() ? proof.getFileName() : "dropoff-proof.jpg");
        map.put("note", proof.getNote() != null ? proof.getNote() : "");
        map.put("uploadedAt", proof.getUploadedAt() != null ? proof.getUploadedAt() : nowMs);
        return map;
    }

    public Bundle acknowledgeReview(String bundleId) {
        String validBundleId = Validator.requireNonBlank(bundleId, "id", 1, Validator.MAX_ID_LENGTH);
        long nowMs = clock.instant().toEpochMilli();

        Bundle updated;
        try {
            updated = bundleRepository.acknowledgeReview(validBundleId, nowMs);
        } catch (ConditionalCheckFailedException ex) {
            throw new NotFoundException(ErrorCode.BUNDLE_NOT_FOUND, "Bundle not found");
        }

        enrich(updated, loadRequestMap());
        int qtyShown = updated.getNewQuantity() != null
                ? updated.getNewQuantity()
                : (updated.getQuantity() != null ? updated.getQuantity() : 0);
        auditService.record(
                "ACKNOWLEDGE",
                updated.getVolunteerName() != null ? updated.getVolunteerName() : "Volunteer",
                String.format("Acknowledged mid-route update on %s (now %d items)", updated.getBundleId(), qtyShown),
                updated.getBundleId()
        );
        return updated;
    }

    boolean releaseExpiredHolds(List<Bundle> bundles, long nowMs) {
        boolean releasedAny = false;
        for (Bundle b : bundles) {
            if ("CLAIMED".equalsIgnoreCase(b.getStatus())
                    && b.getHoldExpiresAt() != null
                    && b.getHoldExpiresAt() <= nowMs) {
                String prevVol = b.getVolunteerName() != null ? b.getVolunteerName() : "Volunteer";
                if (bundleRepository.releaseIfExpired(b.getBundleId(), nowMs)) {
                    releasedAny = true;
                    auditService.record(
                            "HOLD_EXPIRED",
                            "System",
                            String.format("Hold expired for %s (was claimed by %s) — returned to Available", b.getBundleId(), prevVol),
                            b.getBundleId()
                    );
                }
            }
        }
        return releasedAny;
    }

    private Map<String, FrontendShelterRequestDto> loadRequestMap() {
        Map<String, FrontendShelterRequestDto> map = new HashMap<>();
        for (FrontendShelterRequestDto r : requestRepository.findAll()) {
            map.put(r.getRequestId(), r);
        }
        return map;
    }

    private static void enrich(Bundle b, Map<String, FrontendShelterRequestDto> requestMap) {
        if (b.getRequestId() == null) {
            return;
        }
        FrontendShelterRequestDto req = requestMap.get(b.getRequestId());
        if (req != null) {
            b.setShelterName(req.getShelterName());
            b.setShelterLocation(req.getLocation());
            b.setUrgency(req.getUrgency());
        }
    }
}
