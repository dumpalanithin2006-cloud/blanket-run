package com.blanketrun.exception;

public final class ErrorCode {
    public static final String INVALID_JSON = "INVALID_JSON";
    public static final String VALIDATION_ERROR = "VALIDATION_ERROR";
    public static final String NOT_CLAIM_OWNER = "NOT_CLAIM_OWNER";
    public static final String PICKUP_NOT_FOUND = "PICKUP_NOT_FOUND";
    public static final String SHELTER_REQUEST_NOT_FOUND = "SHELTER_REQUEST_NOT_FOUND";
    public static final String PICKUP_ALREADY_CLAIMED = "PICKUP_ALREADY_CLAIMED";
    public static final String ALREADY_CLAIMED = "ALREADY_CLAIMED";
    public static final String BUNDLE_NOT_FOUND = "BUNDLE_NOT_FOUND";
    public static final String REQUEST_NOT_FOUND = "REQUEST_NOT_FOUND";
    public static final String CLAIM_EXPIRED = "CLAIM_EXPIRED";
    public static final String INVALID_STATE = "INVALID_STATE";
    public static final String UNAUTHORIZED = "UNAUTHORIZED";
    public static final String RATE_LIMITED = "RATE_LIMITED";
    public static final String INTERNAL_ERROR = "INTERNAL_ERROR";

    private ErrorCode() {
    }
}
