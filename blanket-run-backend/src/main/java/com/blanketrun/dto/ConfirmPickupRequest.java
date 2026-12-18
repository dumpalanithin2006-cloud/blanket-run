package com.blanketrun.dto;

public class ConfirmPickupRequest {
    private String pickupId;
    private String volunteerName;

    public ConfirmPickupRequest() {
    }

    public ConfirmPickupRequest(String pickupId, String volunteerName) {
        this.pickupId = pickupId;
        this.volunteerName = volunteerName;
    }

    public String getPickupId() {
        return pickupId;
    }

    public void setPickupId(String pickupId) {
        this.pickupId = pickupId;
    }

    public String getVolunteerName() {
        return volunteerName;
    }

    public void setVolunteerName(String volunteerName) {
        this.volunteerName = volunteerName;
    }
}
