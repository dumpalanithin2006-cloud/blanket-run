package com.blanketrun.dto;

import java.util.Map;

public class CreateFrontendRequestDto {
    private String shelterName;
    private String location;
    private String itemType;
    private Integer quantity;
    private String urgency;
    private Double lat;
    private Double lng;
    private Map<String, Object> complianceProfile;

    public CreateFrontendRequestDto() {
    }

    public String getShelterName() { return shelterName; }
    public void setShelterName(String shelterName) { this.shelterName = shelterName; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getItemType() { return itemType; }
    public void setItemType(String itemType) { this.itemType = itemType; }

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }

    public String getUrgency() { return urgency; }
    public void setUrgency(String urgency) { this.urgency = urgency; }

    public Double getLat() { return lat; }
    public void setLat(Double lat) { this.lat = lat; }

    public Double getLng() { return lng; }
    public void setLng(Double lng) { this.lng = lng; }

    public Map<String, Object> getComplianceProfile() { return complianceProfile; }
    public void setComplianceProfile(Map<String, Object> complianceProfile) { this.complianceProfile = complianceProfile; }
}
