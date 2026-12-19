package com.blanketrun.model;

public class ItemDonation {
    private String donationId;
    private String donorName;
    private String location;
    private String itemType;
    private Integer quantity;
    private String collectionPoint;
    private Long createdAt;

    public ItemDonation() {
    }

    public String getDonationId() { return donationId; }
    public void setDonationId(String donationId) { this.donationId = donationId; }

    public String getDonorName() { return donorName; }
    public void setDonorName(String donorName) { this.donorName = donorName; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getItemType() { return itemType; }
    public void setItemType(String itemType) { this.itemType = itemType; }

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }

    public String getCollectionPoint() { return collectionPoint; }
    public void setCollectionPoint(String collectionPoint) { this.collectionPoint = collectionPoint; }

    public Long getCreatedAt() { return createdAt; }
    public void setCreatedAt(Long createdAt) { this.createdAt = createdAt; }
}
