package com.blanketrun.dto;

public class UpdateFrontendRequestDto {
    private Integer quantity;
    private String urgency;

    public UpdateFrontendRequestDto() {
    }

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }

    public String getUrgency() { return urgency; }
    public void setUrgency(String urgency) { this.urgency = urgency; }
}
