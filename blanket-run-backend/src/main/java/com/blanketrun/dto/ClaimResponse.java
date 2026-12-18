package com.blanketrun.dto;

import com.blanketrun.model.PickupStatus;

public class ClaimResponse {
    private String pickupId;
    private PickupStatus status;
    private String claimedBy;
    private Long claimExpiresAt;

    public ClaimResponse() {
    }

    public ClaimResponse(String pickupId, PickupStatus status, String claimedBy, Long claimExpiresAt) {
        this.pickupId = pickupId;
        this.status = status;
        this.claimedBy = claimedBy;
        this.claimExpiresAt = claimExpiresAt;
    }

    public String getPickupId() {
        return pickupId;
    }

    public void setPickupId(String pickupId) {
        this.pickupId = pickupId;
    }

    public PickupStatus getStatus() {
        return status;
    }

    public void setStatus(PickupStatus status) {
        this.status = status;
    }

    public String getClaimedBy() {
        return claimedBy;
    }

    public void setClaimedBy(String claimedBy) {
        this.claimedBy = claimedBy;
    }

    public Long getClaimExpiresAt() {
        return claimExpiresAt;
    }

    public void setClaimExpiresAt(Long claimExpiresAt) {
        this.claimExpiresAt = claimExpiresAt;
    }
}
