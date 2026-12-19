package com.blanketrun.service;

import com.blanketrun.dto.FrontendShelterRequestDto;
import com.blanketrun.dto.StatsResponseDto;
import com.blanketrun.model.Bundle;
import com.blanketrun.model.ItemDonation;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.repository.FrontendRequestRepository;
import com.blanketrun.repository.ItemDonationRepository;
import com.blanketrun.util.CoimbatoreHubs;

import java.time.Clock;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class StatsService {
    private final ItemDonationRepository donationRepository;
    private final FrontendRequestRepository requestRepository;
    private final BundleRepository bundleRepository;
    private final BundleService bundleService;
    private final Clock clock;

    public StatsService(
            ItemDonationRepository donationRepository,
            FrontendRequestRepository requestRepository,
            BundleRepository bundleRepository,
            BundleService bundleService,
            Clock clock) {
        this.donationRepository = donationRepository;
        this.requestRepository = requestRepository;
        this.bundleRepository = bundleRepository;
        this.bundleService = bundleService;
        this.clock = clock;
    }

    public StatsResponseDto getStats() {
        long nowMs = clock.instant().toEpochMilli();
        List<ItemDonation> donations = donationRepository.findAll();
        List<FrontendShelterRequestDto> requests = requestRepository.findAll();
        List<Bundle> bundles = bundleRepository.findAll();
        if (bundleService.releaseExpiredHolds(bundles, nowMs)) {
            bundles = bundleRepository.findAll();
        }

        int blanketsDonated = 0;
        int jacketsDonated = 0;
        for (ItemDonation d : donations) {
            int qty = d.getQuantity() != null ? d.getQuantity() : 0;
            if ("Jackets".equalsIgnoreCase(d.getItemType())) {
                jacketsDonated += qty;
            } else {
                blanketsDonated += qty;
            }
        }

        int deliveriesDone = 0;
        int claimedPickups = 0;
        for (Bundle b : bundles) {
            if ("DELIVERED".equalsIgnoreCase(b.getStatus())) {
                deliveriesDone++;
            } else if ("CLAIMED".equalsIgnoreCase(b.getStatus()) || "PICKED_UP".equalsIgnoreCase(b.getStatus())) {
                claimedPickups++;
            }
        }

        int openRequests = 0;
        int pendingApprovals = 0;
        for (FrontendShelterRequestDto r : requests) {
            if (!"FULFILLED".equalsIgnoreCase(r.getStatus()) && !"REJECTED".equalsIgnoreCase(r.getApprovalStatus())) {
                openRequests++;
            }
            if ("PENDING".equalsIgnoreCase(r.getApprovalStatus())) {
                pendingApprovals++;
            }
        }

        List<Map<String, Object>> collectionPoints = new ArrayList<>();
        for (CoimbatoreHubs.Hub hub : CoimbatoreHubs.HUBS) {
            int availCount = 0;
            int totalItems = 0;
            long latestUpdate = nowMs;
            boolean hasBundle = false;
            for (Bundle b : bundles) {
                if (hub.name().equalsIgnoreCase(b.getCollectionPoint()) && "AVAILABLE".equalsIgnoreCase(b.getStatus())) {
                    availCount++;
                    totalItems += b.getQuantity() != null ? b.getQuantity() : 0;
                    long ts = b.getUpdatedAt() != null ? b.getUpdatedAt() : 0L;
                    if (!hasBundle || ts > latestUpdate) {
                        latestUpdate = ts;
                        hasBundle = true;
                    }
                }
            }
            collectionPoints.add(CoimbatoreHubs.toCollectionPointMap(hub, availCount, totalItems, latestUpdate));
        }

        Map<String, int[]> volTotals = new LinkedHashMap<>();
        for (CoimbatoreHubs.VolunteerSeed seed : CoimbatoreHubs.DEFAULT_VOLUNTEERS) {
            volTotals.put(seed.volunteerName().toLowerCase(), new int[]{seed.baseDeliveriesCount(), seed.baseItemsMoved()});
        }
        for (Bundle b : bundles) {
            if ("DELIVERED".equalsIgnoreCase(b.getStatus()) && b.getVolunteerName() != null) {
                String key = b.getVolunteerName().trim().toLowerCase();
                int[] counts = volTotals.computeIfAbsent(key, k -> new int[]{0, 0});
                counts[0] += 1;
                counts[1] += b.getQuantity() != null ? b.getQuantity() : 0;
            }
        }

        List<Map<String, Object>> volunteers = new ArrayList<>();
        for (CoimbatoreHubs.VolunteerSeed seed : CoimbatoreHubs.DEFAULT_VOLUNTEERS) {
            int[] counts = volTotals.getOrDefault(seed.volunteerName().toLowerCase(), new int[]{0, 0});
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("id", seed.id());
            v.put("volunteerName", seed.volunteerName());
            v.put("phone", seed.phone());
            v.put("area", seed.area());
            v.put("vehicleType", seed.vehicleType());
            v.put("deliveriesCount", counts[0]);
            v.put("itemsMoved", counts[1]);
            v.put("reliabilityScore", seed.reliabilityScore());
            v.put("streakDays", seed.streakDays());
            volunteers.add(v);
        }

        StatsResponseDto stats = new StatsResponseDto();
        stats.setBlanketsDonated(blanketsDonated);
        stats.setJacketsDonated(jacketsDonated);
        stats.setTotalDonated(blanketsDonated + jacketsDonated);
        stats.setDeliveriesDone(deliveriesDone);
        stats.setClaimedPickups(claimedPickups);
        stats.setOpenRequests(openRequests);
        stats.setPendingApprovals(pendingApprovals);
        stats.setActiveVolunteers(volunteers.size());
        stats.setCollectionPoints(collectionPoints);
        stats.setVolunteers(volunteers);
        return stats;
    }
}
