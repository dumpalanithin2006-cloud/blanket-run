package com.blanketrun.dto;

public class ReleaseRequest {
    private String pickupId;
    private String volunteerName;

    public ReleaseRequest() {
    }

    public ReleaseRequest(String pickupId, String volunteerName) {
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
