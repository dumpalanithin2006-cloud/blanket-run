package com.blanketrun.dto;

public class CreateDonationDto {
    private String donorName;
    private String location;
    private String itemType;
    private Integer quantity;

    public CreateDonationDto() {
    }

    public String getDonorName() { return donorName; }
    public void setDonorName(String donorName) { this.donorName = donorName; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getItemType() { return itemType; }
    public void setItemType(String itemType) { this.itemType = itemType; }

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
}
