package com.blanketrun.dto;

public class UpdateShelterRequestDto {
    private String itemNeeded;
    private String itemType;
    private String location;
    private Integer quantity;
    private String urgency;
    private String status;
    private String notes;

    public UpdateShelterRequestDto() {
    }

    public String getItemNeeded() { return itemNeeded; }
    public void setItemNeeded(String itemNeeded) { this.itemNeeded = itemNeeded; }

    public String getItemType() { return itemType; }
    public void setItemType(String itemType) { this.itemType = itemType; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }

    public String getUrgency() { return urgency; }
    public void setUrgency(String urgency) { this.urgency = urgency; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}