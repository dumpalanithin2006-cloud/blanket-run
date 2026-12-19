package com.blanketrun.service;

import com.blanketrun.dto.CreateDonationDto;
import com.blanketrun.dto.FrontendShelterRequestDto;
import com.blanketrun.exception.ValidationException;
import com.blanketrun.model.Bundle;
import com.blanketrun.model.ItemDonation;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.repository.FrontendRequestRepository;
import com.blanketrun.repository.ItemDonationRepository;
import com.blanketrun.util.CoimbatoreHubs;
import com.blanketrun.util.Validator;

import java.time.Clock;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

public class ItemDonationService {
    private static final int MAX_QUANTITY = 5000;

    private final ItemDonationRepository donationRepository;
    private final BundleRepository bundleRepository;
    private final FrontendRequestRepository requestRepository;
    private final AuditService auditService;
    private final Clock clock;

    public ItemDonationService(
            ItemDonationRepository donationRepository,
            BundleRepository bundleRepository,
            FrontendRequestRepository requestRepository,
            AuditService auditService,
            Clock clock) {
        this.donationRepository = donationRepository;
        this.bundleRepository = bundleRepository;
        this.requestRepository = requestRepository;
        this.auditService = auditService;
        this.clock = clock;
    }

    public List<ItemDonation> listDonations() {
        return donationRepository.findAll();
    }

    public ItemDonation createDonation(CreateDonationDto dto) {
        if (dto == null) {
            throw new ValidationException("Request body is required.");
        }
        String donorName = Validator.requireNonBlank(dto.getDonorName(), "donorName", 2, Validator.MAX_DONOR_NAME_LENGTH);
        String location = Validator.requireNonBlank(dto.getLocation(), "location", 3, 200);
        String itemType = normalizeItemType(dto.getItemType());
        int quantity = Validator.requirePositiveInt(dto.getQuantity(), "quantity", 1, MAX_QUANTITY);

        long nowMs = clock.instant().toEpochMilli();
        CoimbatoreHubs.Hub hub = CoimbatoreHubs.pickForLocation(location);

        String donationId = "DON-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        ItemDonation donation = new ItemDonation();
        donation.setDonationId(donationId);
        donation.setDonorName(donorName);
        donation.setLocation(location);
        donation.setItemType(itemType);
        donation.setQuantity(quantity);
        donation.setCollectionPoint(hub.name());
        donation.setCreatedAt(nowMs);
        donationRepository.create(donation);

        FrontendShelterRequestDto matchedReq = findMatchingRequest(itemType);
        String bundleId = "BND-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        double distanceKm = matchedReq != null && matchedReq.getLat() != null && matchedReq.getLng() != null
                ? CoimbatoreHubs.estimateDistanceKm(hub.lat(), hub.lng(), matchedReq.getLat(), matchedReq.getLng())
                : 2.0;

        Bundle bundle = new Bundle();
        bundle.setBundleId(bundleId);
        bundle.setCollectionPoint(hub.name());
        bundle.setItemType(itemType);
        bundle.setQuantity(quantity);
        bundle.setStatus("AVAILABLE");
        bundle.setVolunteerName(null);
        bundle.setHoldExpiresAt(null);
        bundle.setUpdatedAt(nowMs);
        bundle.setDistanceKm(distanceKm);
        bundle.setLat(hub.lat());
        bundle.setLng(hub.lng());
        bundle.setRequestId(matchedReq != null ? matchedReq.getRequestId() : null);
        bundle.setShelterName(matchedReq != null ? matchedReq.getShelterName() : "Coimbatore Central Pool");
        bundle.setShelterLocation(matchedReq != null ? matchedReq.getLocation() : hub.area());
        bundle.setUrgency(matchedReq != null ? matchedReq.getUrgency() : "MEDIUM");
        bundle.setNeedsReview(false);
        bundle.setPreviousQuantity(null);
        bundle.setNewQuantity(null);
        bundleRepository.create(bundle);

        auditService.record(
                "DONATION",
                donorName,
                String.format("Donated %d %s (%s at %s)", quantity, itemType, bundleId, hub.name()),
                donationId
        );

        return donation;
    }

    private FrontendShelterRequestDto findMatchingRequest(String itemType) {
        List<FrontendShelterRequestDto> requests = requestRepository.findAll();
        return requests.stream()
                .filter(r -> "APPROVED".equalsIgnoreCase(r.getApprovalStatus())
                        && !"FULFILLED".equalsIgnoreCase(r.getStatus())
                        && !"CLOSED".equalsIgnoreCase(r.getStatus())
                        && itemType.equalsIgnoreCase(r.getItemType()))
                .max(Comparator.comparingInt(r -> urgencyRank(r.getUrgency())))
                .orElseGet(() -> requests.stream()
                        .filter(r -> "APPROVED".equalsIgnoreCase(r.getApprovalStatus()))
                        .findFirst()
                        .orElse(null));
    }

    private static int urgencyRank(String urgency) {
        if ("URGENT".equalsIgnoreCase(urgency) || "HIGH".equalsIgnoreCase(urgency)) {
            return 3;
        }
        if ("MEDIUM".equalsIgnoreCase(urgency)) {
            return 2;
        }
        return 1;
    }

    public static String normalizeItemType(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ValidationException("itemType is required (Blankets or Jackets).");
        }
        String trimmed = raw.trim();
        if (trimmed.equalsIgnoreCase("Blankets")) {
            return "Blankets";
        }
        if (trimmed.equalsIgnoreCase("Jackets")) {
            return "Jackets";
        }
        throw new ValidationException("itemType must be Blankets or Jackets.");
    }
}
