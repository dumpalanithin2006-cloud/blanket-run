package com.blanketrun.dto;

public class BundleClaimRequestDto {
    private String volunteerName;
    private String requestToken;

    public BundleClaimRequestDto() {
    }

    public BundleClaimRequestDto(String volunteerName, String requestToken) {
        this.volunteerName = volunteerName;
        this.requestToken = requestToken;
    }

    public String getVolunteerName() { return volunteerName; }
    public void setVolunteerName(String volunteerName) { this.volunteerName = volunteerName; }

    public String getRequestToken() { return requestToken; }
    public void setRequestToken(String requestToken) { this.requestToken = requestToken; }
}
