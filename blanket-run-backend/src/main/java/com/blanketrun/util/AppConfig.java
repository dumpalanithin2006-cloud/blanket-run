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

    public static String getBundlesTable() {
        return getEnvOrDefault("BUNDLES_TABLE", "blanket-run-bundles");
    }

    public static String getAuditTable() {
        return getEnvOrDefault("AUDIT_TABLE", "blanket-run-audit");
    }

    public static String getIdempotencyTable() {
        return getEnvOrDefault("IDEMPOTENCY_TABLE", "blanket-run-idempotency");
    }

    public static String getAuthChallengesTable() {
        return getEnvOrDefault("AUTH_CHALLENGES_TABLE", "blanket-run-auth-challenges");
    }

    public static String getAuthSessionsTable() {
        return getEnvOrDefault("AUTH_SESSIONS_TABLE", "blanket-run-auth-sessions");
    }

    public static String getOtpDeliveryMode() {
        return getEnvOrDefault("OTP_DELIVERY_MODE", "demo").toLowerCase();
    }

    public static String getOtpFromEmail() {
        return getEnvOrDefault("OTP_FROM_EMAIL", "");
    }

    public static boolean isRequireAuth() {
        return "true".equalsIgnoreCase(getEnvOrDefault("REQUIRE_AUTH", "false"));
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
