package com.blanketrun.util;

public final class AppConfig {
    public static final String DEFAULT_REGION = "us-east-1";
    public static final String DEFAULT_ALLOWED_ORIGIN = "*";
    public static final long DEFAULT_CLAIM_TTL_SECONDS = 900L;

    private AppConfig() {
    }

    public static String getPickupsTable() {
        return getEnvOrDefault("PICKUPS_TABLE", "blanket-run-pickups");
    }

    public static String getShelterRequestsTable() {
        return getEnvOrDefault("SHELTER_REQUESTS_TABLE", "blanket-run-shelter-requests");
    }

    public static String getDonationsTable() {
        return getEnvOrDefault("DONATIONS_TABLE", "blanket-run-donations");
    }

    public static long getClaimTtlSeconds() {
        String raw = System.getenv("CLAIM_TTL_SECONDS");
        if (raw == null || raw.isBlank()) {
            return DEFAULT_CLAIM_TTL_SECONDS;
        }
        try {
            long parsed = Long.parseLong(raw.trim());
            return parsed > 0 ? parsed : DEFAULT_CLAIM_TTL_SECONDS;
        } catch (NumberFormatException ex) {
            return DEFAULT_CLAIM_TTL_SECONDS;
        }
    }

    public static String getAllowedOrigin() {
        return getEnvOrDefault("ALLOWED_ORIGIN", DEFAULT_ALLOWED_ORIGIN);
    }

    public static String getDynamoDbEndpoint() {
        String endpoint = System.getenv("DYNAMODB_ENDPOINT");
        return (endpoint == null || endpoint.isBlank()) ? null : endpoint.trim();
    }

    public static String getAwsRegion() {
        return getEnvOrDefault("AWS_REGION", DEFAULT_REGION);
    }

    private static String getEnvOrDefault(String name, String defaultValue) {
        String value = System.getenv(name);
        return (value == null || value.isBlank()) ? defaultValue : value.trim();
    }
}
