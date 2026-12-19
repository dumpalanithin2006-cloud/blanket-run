package com.blanketrun.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public class RequestOtpResponseDto {
    private boolean challengeSent;
    private String maskedContact;
    private int expiresInSeconds;
    private String deliveryMode;
    private String demoOtp;

    public RequestOtpResponseDto() {
    }

    public RequestOtpResponseDto(boolean challengeSent, String maskedContact, int expiresInSeconds, String deliveryMode, String demoOtp) {
        this.challengeSent = challengeSent;
        this.maskedContact = maskedContact;
        this.expiresInSeconds = expiresInSeconds;
        this.deliveryMode = deliveryMode;
        this.demoOtp = demoOtp;
    }

    public boolean isChallengeSent() {
        return challengeSent;
    }

    public void setChallengeSent(boolean challengeSent) {
        this.challengeSent = challengeSent;
    }

    public String getMaskedContact() {
        return maskedContact;
    }

    public void setMaskedContact(String maskedContact) {
        this.maskedContact = maskedContact;
    }

    public int getExpiresInSeconds() {
        return expiresInSeconds;
    }

    public void setExpiresInSeconds(int expiresInSeconds) {
        this.expiresInSeconds = expiresInSeconds;
    }

    public String getDeliveryMode() {
        return deliveryMode;
    }

    public void setDeliveryMode(String deliveryMode) {
        this.deliveryMode = deliveryMode;
    }

    public String getDemoOtp() {
        return demoOtp;
    }

    public void setDemoOtp(String demoOtp) {
        this.demoOtp = demoOtp;
    }
}
