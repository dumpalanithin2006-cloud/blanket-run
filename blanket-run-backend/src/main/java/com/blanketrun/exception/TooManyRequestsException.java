package com.blanketrun.exception;

public class TooManyRequestsException extends ApiException {
    public TooManyRequestsException(String message) {
        super(429, ErrorCode.RATE_LIMITED, message);
    }
}
