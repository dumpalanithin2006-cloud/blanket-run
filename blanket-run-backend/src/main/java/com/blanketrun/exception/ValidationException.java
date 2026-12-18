package com.blanketrun.exception;

public class ValidationException extends ApiException {
    public ValidationException(String message) {
        super(400, ErrorCode.VALIDATION_ERROR, message);
    }

    public ValidationException(String errorCode, String message) {
        super(400, errorCode, message);
    }
}
