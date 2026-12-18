package com.blanketrun.dto;

import com.blanketrun.model.PickupStatus;

public class ConfirmPickupResponse {
    private String pickupId;
    private PickupStatus status;
    private String claimedBy;
    private String confirmedAt;

    public ConfirmPickupResponse() {
    }

    public ConfirmPickupResponse(String pickupId, PickupStatus status, String claimedBy, String confirmedAt) {
        this.pickupId = pickupId;
        this.status = status;
        this.claimedBy = claimedBy;
        this.confirmedAt = confirmedAt;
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

    public String getConfirmedAt() {
        return confirmedAt;
    }

    public void setConfirmedAt(String confirmedAt) {
        this.confirmedAt = confirmedAt;
    }
}
