package com.blanketrun.model;

public class AuthSession {
    private String tokenHash;
    private String userId;
    private String role;
    private String name;
    private String maskedContact;
    private String area;
    private String vehicleType;
    private String shelterName;
    private long createdAtEpochSec;
    private long expiresAtEpochSec;
    private long ttlEpochSec;

    public String getTokenHash() {
        return tokenHash;
    }

    public void setTokenHash(String tokenHash) {
        this.tokenHash = tokenHash;
    }

    public String getUserId() {
        return userId;
    }

    public void setUserId(String userId) {
        this.userId = userId;
    }

    public String getRole() {
        return role;
    }

    public void setRole(String role) {
        this.role = role;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getMaskedContact() {
        return maskedContact;
    }

    public void setMaskedContact(String maskedContact) {
        this.maskedContact = maskedContact;
    }

    public String getArea() {
        return area;
    }

    public void setArea(String area) {
        this.area = area;
    }

    public String getVehicleType() {
        return vehicleType;
    }

    public void setVehicleType(String vehicleType) {
        this.vehicleType = vehicleType;
    }

    public String getShelterName() {
        return shelterName;
    }

    public void setShelterName(String shelterName) {
        this.shelterName = shelterName;
    }

    public long getCreatedAtEpochSec() {
        return createdAtEpochSec;
    }

    public void setCreatedAtEpochSec(long createdAtEpochSec) {
        this.createdAtEpochSec = createdAtEpochSec;
    }

    public long getExpiresAtEpochSec() {
        return expiresAtEpochSec;
    }

    public void setExpiresAtEpochSec(long expiresAtEpochSec) {
        this.expiresAtEpochSec = expiresAtEpochSec;
    }

    public long getTtlEpochSec() {
        return ttlEpochSec;
    }

    public void setTtlEpochSec(long ttlEpochSec) {
        this.ttlEpochSec = ttlEpochSec;
    }
}
