package com.blanketrun.model;

public class ShelterRequest {
    private String id;
    private String shelterName;
    private String itemNeeded;
    private String itemType;
    private String location;
    private Integer quantity;
    private ShelterUrgency urgency;
    private ShelterRequestStatus status;
    private String notes;
    private String createdAt;
    private String updatedAt;

    public ShelterRequest() {
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getShelterName() { return shelterName; }
    public void setShelterName(String shelterName) { this.shelterName = shelterName; }

    public String getItemNeeded() { return itemNeeded; }
    public void setItemNeeded(String itemNeeded) { this.itemNeeded = itemNeeded; }

    public String getItemType() { return itemType; }
    public void setItemType(String itemType) { this.itemType = itemType; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }

    public ShelterUrgency getUrgency() { return urgency; }
    public void setUrgency(ShelterUrgency urgency) { this.urgency = urgency; }

    public ShelterRequestStatus getStatus() { return status; }
    public void setStatus(ShelterRequestStatus status) { this.status = status; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }

    public String getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}