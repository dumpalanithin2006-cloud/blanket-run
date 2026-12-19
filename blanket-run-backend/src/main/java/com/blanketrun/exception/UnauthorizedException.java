package com.blanketrun.exception;

public class UnauthorizedException extends ApiException {
    public UnauthorizedException(String message) {
        super(401, ErrorCode.UNAUTHORIZED, message);
    }
}
