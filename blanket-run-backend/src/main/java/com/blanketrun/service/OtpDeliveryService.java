package com.blanketrun.service;

public interface OtpDeliveryService {
    void deliverOtp(String contact, String otp, int expiresInSeconds);
}
