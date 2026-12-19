package com.blanketrun.exception;

public class ConflictException extends ApiException {
    private final String claimedBy;

    public ConflictException(String errorCode, String message) {
        this(errorCode, message, null);
    }

    public ConflictException(String errorCode, String message, String claimedBy) {
        super(409, errorCode, message);
        this.claimedBy = claimedBy;
    }

    public String getClaimedBy() {
        return claimedBy;
    }
}
