package com.blanketrun.dto;

import com.blanketrun.model.PickupStatus;

public class ReleaseResponse {
    private String pickupId;
    private PickupStatus status;

    public ReleaseResponse() {
    }

    public ReleaseResponse(String pickupId, PickupStatus status) {
        this.pickupId = pickupId;
        this.status = status;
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
}
