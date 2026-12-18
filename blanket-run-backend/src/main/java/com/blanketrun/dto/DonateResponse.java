package com.blanketrun.dto;

import java.math.BigDecimal;

public class DonateResponse {
    private String donationId;
    private BigDecimal amount;
    private String currency;
    private String message;

    public DonateResponse() {
    }

    public DonateResponse(String donationId, BigDecimal amount, String currency, String message) {
        this.donationId = donationId;
        this.amount = amount;
        this.currency = currency;
        this.message = message;
    }

    public String getDonationId() {
        return donationId;
    }

    public void setDonationId(String donationId) {
        this.donationId = donationId;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public String getCurrency() {
        return currency;
    }

    public void setCurrency(String currency) {
        this.currency = currency;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}
