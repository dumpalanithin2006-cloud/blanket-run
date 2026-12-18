package com.blanketrun.util;

import com.blanketrun.exception.ErrorCode;
import com.blanketrun.exception.ValidationException;
import com.fasterxml.jackson.core.JsonProcessingException;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.Map;
import java.util.stream.Collectors;

public final class Validator {
    public static final int MAX_PICKUP_ID_LENGTH = 64;
    public static final int MIN_VOLUNTEER_NAME_LENGTH = 2;
    public static final int MAX_VOLUNTEER_NAME_LENGTH = 60;
    public static final int MAX_ID_LENGTH = 64;
    public static final int MAX_SHELTER_NAME_LENGTH = 120;
    public static final int MAX_ITEM_NEEDED_LENGTH = 120;
    public static final int MAX_NOTES_LENGTH = 500;
    public static final int MAX_DONOR_NAME_LENGTH = 80;
    public static final int MAX_MESSAGE_LENGTH = 300;
    public static final BigDecimal MAX_DONATION_AMOUNT = new BigDecimal("100000");

    private Validator() {
    }

    public static String requireBody(String body) {
        if (body == null || body.isBlank()) {
            throw new ValidationException(ErrorCode.VALIDATION_ERROR, "Request body is required.");
        }
        return body;
    }

    public static <T> T parseJson(String body, Class<T> clazz) {
        String nonBlankBody = requireBody(body);
        try {
            T parsed = JsonUtil.fromJson(nonBlankBody, clazz);
            if (parsed == null) {
                throw new ValidationException(ErrorCode.INVALID_JSON, "Malformed JSON request body.");
            }
            return parsed;
        } catch (JsonProcessingException ex) {
            throw new ValidationException(ErrorCode.INVALID_JSON, "Malformed JSON request body.");
        }
    }

    public static String requireNonBlank(String value, String fieldName, int minLength, int maxLength) {
        if (value == null || value.isBlank()) {
            throw new ValidationException(fieldName + " is required.");
        }
        String trimmed = value.trim();
        if (trimmed.length() < minLength || trimmed.length() > maxLength) {
            throw new ValidationException(
                    String.format("%s must be between %d and %d characters.", fieldName, minLength, maxLength));
        }
        return trimmed;
    }

    public static String optionalTrimmed(String value, String fieldName, int maxLength) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > maxLength) {
            throw new ValidationException(
                    String.format("%s must not exceed %d characters.", fieldName, maxLength));
        }
        return trimmed;
    }

    public static int requirePositiveInt(Integer value, String fieldName, int min, int max) {
        if (value == null) {
            throw new ValidationException(fieldName + " is required.");
        }
        if (value < min || value > max) {
            throw new ValidationException(
                    String.format("%s must be between %d and %d.", fieldName, min, max));
        }
        return value;
    }

    public static BigDecimal validateDonationAmount(BigDecimal amount) {
        if (amount == null) {
            throw new ValidationException("amount is required.");
        }
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ValidationException("amount must be greater than 0.");
        }
        if (amount.compareTo(MAX_DONATION_AMOUNT) > 0) {
            throw new ValidationException("amount must not exceed 100000.");
        }
        BigDecimal normalized = amount.stripTrailingZeros();
        if (normalized.scale() > 2) {
            throw new ValidationException("amount must have at most 2 decimal places.");
        }
        return amount;
    }

    public static <E extends Enum<E>> E parseEnum(String raw, Class<E> enumClass, String fieldName) {
        if (raw == null || raw.isBlank()) {
            throw new ValidationException(fieldName + " is required.");
        }
        String normalized = raw.trim().toUpperCase();
        try {
            return Enum.valueOf(enumClass, normalized);
        } catch (IllegalArgumentException ex) {
            String allowed = Arrays.stream(enumClass.getEnumConstants())
                    .map(Enum::name)
                    .collect(Collectors.joining(", "));
            throw new ValidationException(
                    String.format("Invalid %s '%s'. Allowed values: %s.", fieldName, raw.trim(), allowed));
        }
    }

    public static String requirePathParam(Map<String, String> pathParams, String name, int maxLength) {
        if (pathParams == null || !pathParams.containsKey(name)) {
            throw new ValidationException("Path parameter '" + name + "' is required.");
        }
        return requireNonBlank(pathParams.get(name), name, 1, maxLength);
    }
}
