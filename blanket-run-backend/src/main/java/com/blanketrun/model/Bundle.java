package com.blanketrun.model;

import java.util.Map;

public class Bundle {
    private String bundleId;
    private String collectionPoint;
    private String itemType;
    private Integer quantity;
    private String status;
    private String volunteerName;
    private Long holdExpiresAt;
    private Long updatedAt;
    private Double distanceKm;
    private Double lat;
    private Double lng;
    private String requestId;
    private String shelterName;
    private String shelterLocation;
    private String urgency;
    private Boolean needsReview;
    private Integer previousQuantity;
    private Integer newQuantity;
    private Map<String, Object> deliveryPhoto;

    public Bundle() {
    }

    public String getBundleId() { return bundleId; }
    public void setBundleId(String bundleId) { this.bundleId = bundleId; }

    public String getCollectionPoint() { return collectionPoint; }
    public void setCollectionPoint(String collectionPoint) { this.collectionPoint = collectionPoint; }

    public String getItemType() { return itemType; }
    public void setItemType(String itemType) { this.itemType = itemType; }

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getVolunteerName() { return volunteerName; }
    public void setVolunteerName(String volunteerName) { this.volunteerName = volunteerName; }

    public Long getHoldExpiresAt() { return holdExpiresAt; }
    public void setHoldExpiresAt(Long holdExpiresAt) { this.holdExpiresAt = holdExpiresAt; }

    public Long getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Long updatedAt) { this.updatedAt = updatedAt; }

    public Double getDistanceKm() { return distanceKm; }
    public void setDistanceKm(Double distanceKm) { this.distanceKm = distanceKm; }

    public Double getLat() { return lat; }
    public void setLat(Double lat) { this.lat = lat; }

    public Double getLng() { return lng; }
    public void setLng(Double lng) { this.lng = lng; }

    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }

    public String getShelterName() { return shelterName; }
    public void setShelterName(String shelterName) { this.shelterName = shelterName; }

    public String getShelterLocation() { return shelterLocation; }
    public void setShelterLocation(String shelterLocation) { this.shelterLocation = shelterLocation; }

    public String getUrgency() { return urgency; }
    public void setUrgency(String urgency) { this.urgency = urgency; }

    public Boolean getNeedsReview() { return needsReview; }
    public void setNeedsReview(Boolean needsReview) { this.needsReview = needsReview; }

    public Integer getPreviousQuantity() { return previousQuantity; }
    public void setPreviousQuantity(Integer previousQuantity) { this.previousQuantity = previousQuantity; }

    public Integer getNewQuantity() { return newQuantity; }
    public void setNewQuantity(Integer newQuantity) { this.newQuantity = newQuantity; }

    public Map<String, Object> getDeliveryPhoto() { return deliveryPhoto; }
    public void setDeliveryPhoto(Map<String, Object> deliveryPhoto) { this.deliveryPhoto = deliveryPhoto; }
}
