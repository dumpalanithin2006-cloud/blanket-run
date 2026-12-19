package com.blanketrun.dto;

import com.blanketrun.model.Bundle;

public class BundleClaimResponseDto {
    private String bundleId;
    private String volunteerName;
    private String status;
    private Long holdExpiresAt;
    private Bundle bundle;

    public BundleClaimResponseDto() {
    }

    public BundleClaimResponseDto(String bundleId, String volunteerName, String status, Long holdExpiresAt, Bundle bundle) {
        this.bundleId = bundleId;
        this.volunteerName = volunteerName;
        this.status = status;
        this.holdExpiresAt = holdExpiresAt;
        this.bundle = bundle;
    }

    public String getBundleId() { return bundleId; }
    public void setBundleId(String bundleId) { this.bundleId = bundleId; }

    public String getVolunteerName() { return volunteerName; }
    public void setVolunteerName(String volunteerName) { this.volunteerName = volunteerName; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public Long getHoldExpiresAt() { return holdExpiresAt; }
    public void setHoldExpiresAt(Long holdExpiresAt) { this.holdExpiresAt = holdExpiresAt; }

    public Bundle getBundle() { return bundle; }
    public void setBundle(Bundle bundle) { this.bundle = bundle; }
}
