package com.blanketrun.util;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class CoimbatoreHubs {
    public record Hub(String id, String name, String area, double lat, double lng, int capacity) {
    }

    public record VolunteerSeed(
            String id,
            String volunteerName,
            String phone,
            String area,
            String vehicleType,
            int baseDeliveriesCount,
            int baseItemsMoved,
            int reliabilityScore,
            int streakDays) {
    }

    public static final List<Hub> HUBS = List.of(
            new Hub("CP-1", "RS Puram Community Hall", "RS Puram, Coimbatore", 11.0085, 76.9510, 120),
            new Hub("CP-2", "Gandhipuram Bus Stand Hub", "Gandhipuram, Coimbatore", 11.0168, 76.9674, 140),
            new Hub("CP-3", "Peelamedu PSG Tech Gate", "Peelamedu, Coimbatore", 11.0247, 77.0028, 100),
            new Hub("CP-4", "Race Course Civic Center", "Race Course, Coimbatore", 10.9985, 76.9742, 90),
            new Hub("CP-5", "Saibaba Colony Welfare Depot", "Saibaba Colony, Coimbatore", 11.0282, 76.9435, 80)
    );

    public static final List<VolunteerSeed> DEFAULT_VOLUNTEERS = List.of(
            new VolunteerSeed("VOL-1", "Ravi", "+91 98422 11041", "RS Puram, Coimbatore", "Car", 0, 0, 98, 6),
            new VolunteerSeed("VOL-2", "Arjun", "+91 98422 22089", "Gandhipuram, Coimbatore", "Car", 0, 0, 96, 4),
            new VolunteerSeed("VOL-3", "Divya", "+91 98422 33112", "Peelamedu, Coimbatore", "Bike", 0, 0, 99, 7),
            new VolunteerSeed("VOL-4", "Karthik", "+91 98422 44210", "Race Course, Coimbatore", "Van", 0, 0, 97, 9),
            new VolunteerSeed("VOL-5", "Meena", "+91 98422 55390", "Saibaba Colony, Coimbatore", "Bike", 0, 0, 95, 3)
    );

    private CoimbatoreHubs() {
    }

    public static Hub pickForLocation(String locationText) {
        if (locationText != null && !locationText.isBlank()) {
            String lower = locationText.toLowerCase();
            for (Hub hub : HUBS) {
                String areaKey = hub.area().split(",")[0].trim().toLowerCase();
                if (lower.contains(areaKey)) {
                    return hub;
                }
            }
            if (lower.contains("ukkadam") || lower.contains("kuniyamuthur")) {
                return HUBS.get(0);
            }
            if (lower.contains("singanallur")) {
                return HUBS.get(2);
            }
        }
        return HUBS.get(0);
    }

    public static double estimateDistanceKm(double lat1, double lng1, double lat2, double lng2) {
        double earthRadiusKm = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        double km = Math.max(0.8, earthRadiusKm * c);
        return Math.round(km * 10.0) / 10.0;
    }

    public static Map<String, Object> toCollectionPointMap(Hub hub, int availableBundles, int totalItems, long updatedAt) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", hub.id());
        map.put("name", hub.name());
        map.put("area", hub.area());
        map.put("lat", hub.lat());
        map.put("lng", hub.lng());
        map.put("capacity", hub.capacity());
        map.put("availableBundles", availableBundles);
        map.put("totalItems", totalItems);
        map.put("updatedAt", updatedAt);
        return map;
    }
}
