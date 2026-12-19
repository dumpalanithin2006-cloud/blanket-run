package com.blanketrun.service;

import com.blanketrun.dto.ApprovalRequestDto;
import com.blanketrun.dto.CreateFrontendRequestDto;
import com.blanketrun.dto.FrontendShelterRequestDto;
import com.blanketrun.dto.UpdateFrontendRequestDto;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.exception.NotFoundException;
import com.blanketrun.exception.ValidationException;
import com.blanketrun.model.Bundle;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.repository.FrontendRequestRepository;
import com.blanketrun.util.CoimbatoreHubs;
import com.blanketrun.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;

import java.time.Clock;
import java.util.List;
import java.util.UUID;

public class FrontendRequestService {
    private static final int MAX_QUANTITY = 5000;

    private final FrontendRequestRepository requestRepository;
    private final BundleRepository bundleRepository;
    private final AuditService auditService;
    private final Clock clock;

    public FrontendRequestService(
            FrontendRequestRepository requestRepository,
            BundleRepository bundleRepository,
            AuditService auditService,
            Clock clock) {
        this.requestRepository = requestRepository;
        this.bundleRepository = bundleRepository;
        this.auditService = auditService;
        this.clock = clock;
    }

    public List<FrontendShelterRequestDto> listRequests() {
        return requestRepository.findAll();
    }

    public FrontendShelterRequestDto createRequest(CreateFrontendRequestDto dto) {
        if (dto == null) {
            throw new ValidationException("Request body is required.");
        }
        String shelterName = Validator.requireNonBlank(dto.getShelterName(), "shelterName", 2, Validator.MAX_SHELTER_NAME_LENGTH);
        String location = Validator.requireNonBlank(dto.getLocation(), "location", 3, 200);
        String itemType = ItemDonationService.normalizeItemType(dto.getItemType());
        int quantity = Validator.requirePositiveInt(dto.getQuantity(), "quantity", 1, MAX_QUANTITY);
        String urgency = normalizeUrgency(dto.getUrgency() != null ? dto.getUrgency() : "MEDIUM");

        long nowMs = clock.instant().toEpochMilli();
        CoimbatoreHubs.Hub hub = CoimbatoreHubs.pickForLocation(location);
        String requestId = "REQ-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        double offsetLat = ((Math.abs(requestId.hashCode()) % 100) - 50) * 0.00025;
        double offsetLng = ((Math.abs((requestId + "x").hashCode()) % 100) - 50) * 0.00025;

        FrontendShelterRequestDto req = new FrontendShelterRequestDto();
        req.setRequestId(requestId);
        req.setShelterName(shelterName);
        req.setLocation(location);
        req.setItemType(itemType);
        req.setQuantity(quantity);
        req.setPreviousQuantity(null);
        req.setNeedsReview(false);
        req.setApprovalStatus("PENDING");
        req.setUrgency(urgency);
        req.setStatus("OPEN");
        req.setFulfilledQuantity(0);
        req.setLat(dto.getLat() != null
                ? dto.getLat()
                : Math.round((hub.lat() + offsetLat) * 10000.0) / 10000.0);
        req.setLng(dto.getLng() != null
                ? dto.getLng()
                : Math.round((hub.lng() + offsetLng) * 10000.0) / 10000.0);
        req.setComplianceProfile(dto.getComplianceProfile());
        req.setCreatedAt(nowMs);
        req.setUpdatedAt(nowMs);

        requestRepository.create(req);

        auditService.record(
                "REQUEST",
                shelterName,
                String.format("Submitted %s request for %d %s (Pending approval)", urgency, quantity, itemType),
                requestId
        );

        return req;
    }

    public FrontendShelterRequestDto updateRequest(String requestId, UpdateFrontendRequestDto dto) {
        String validId = Validator.requireNonBlank(requestId, "id", 1, Validator.MAX_ID_LENGTH);
        if (dto == null || (dto.getQuantity() == null && dto.getUrgency() == null)) {
            throw new ValidationException("At least one of quantity or urgency must be provided.");
        }

        FrontendShelterRequestDto existing = requestRepository.findById(validId)
                .orElseThrow(() -> new NotFoundException(ErrorCode.REQUEST_NOT_FOUND, "Request not found"));

        int oldQty = existing.getQuantity() != null ? existing.getQuantity() : 0;
        int nextQty = dto.getQuantity() != null
                ? Validator.requirePositiveInt(dto.getQuantity(), "quantity", 1, MAX_QUANTITY)
                : oldQty;
        boolean qtyChanged = nextQty != oldQty;

        String nextUrgency = dto.getUrgency() != null
                ? normalizeUrgency(dto.getUrgency())
                : existing.getUrgency();

        String nextStatus = FrontendRequestRepository.computeStatus(nextQty, existing.getFulfilledQuantity());
        long nowMs = clock.instant().toEpochMilli();

        FrontendShelterRequestDto updated;
        try {
            updated = requestRepository.updateRequest(
                    validId,
                    qtyChanged ? oldQty : null,
                    nextQty,
                    qtyChanged ? Boolean.TRUE : null,
                    nextUrgency,
                    nextStatus,
                    nowMs
            );
        } catch (ConditionalCheckFailedException ex) {
            throw new NotFoundException(ErrorCode.REQUEST_NOT_FOUND, "Request not found");
        }

        int flaggedCount = 0;
        List<Bundle> bundles = bundleRepository.findAll();
        for (Bundle b : bundles) {
            if (!validId.equals(b.getRequestId())) {
                continue;
            }
            if ("CLAIMED".equalsIgnoreCase(b.getStatus()) || "PICKED_UP".equalsIgnoreCase(b.getStatus())) {
                if (qtyChanged) {
                    bundleRepository.flagNeedsReview(b.getBundleId(), oldQty, nextQty, nextUrgency, nowMs);
                    flaggedCount++;
                } else {
                    bundleRepository.updateUrgency(b.getBundleId(), nextUrgency, nowMs);
                }
            } else if ("AVAILABLE".equalsIgnoreCase(b.getStatus())) {
                bundleRepository.updateUrgency(b.getBundleId(), nextUrgency, nowMs);
            }
        }

        String msg = qtyChanged
                ? String.format("Updated %s quantity: %d -> %d%s",
                        validId, oldQty, nextQty,
                        flaggedCount > 0 ? String.format(" (%d active pickup flagged Needs Review)", flaggedCount) : "")
                : String.format("Updated %s urgency to %s", validId, nextUrgency);

        auditService.record("REQUEST_EDIT", existing.getShelterName(), msg, validId);
        return updated;
    }

    public FrontendShelterRequestDto approveRequest(String requestId, ApprovalRequestDto dto) {
        String validId = Validator.requireNonBlank(requestId, "id", 1, Validator.MAX_ID_LENGTH);
        if (dto == null || dto.getApprove() == null) {
            throw new ValidationException("approve boolean field is required.");
        }

        boolean approve = Boolean.TRUE.equals(dto.getApprove());
        String nextApproval = approve ? "APPROVED" : "REJECTED";
        long nowMs = clock.instant().toEpochMilli();

        FrontendShelterRequestDto updated;
        try {
            updated = requestRepository.updateApproval(validId, nextApproval, nowMs);
        } catch (ConditionalCheckFailedException ex) {
            throw new NotFoundException(ErrorCode.REQUEST_NOT_FOUND, "Request not found");
        }

        auditService.record(
                "APPROVAL",
                "Admin",
                String.format("%s %s (%s)", approve ? "Approved" : "Rejected", updated.getShelterName(), validId),
                validId
        );

        return updated;
    }

    private static String normalizeUrgency(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ValidationException("urgency must be LOW, MEDIUM, or URGENT.");
        }
        String normalized = raw.trim().toUpperCase();
        if ("HIGH".equals(normalized)) {
            return "URGENT";
        }
        if ("LOW".equals(normalized) || "MEDIUM".equals(normalized) || "URGENT".equals(normalized)) {
            return normalized;
        }
        throw new ValidationException("urgency must be LOW, MEDIUM, or URGENT.");
    }
}
