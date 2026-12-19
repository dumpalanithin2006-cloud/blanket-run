package com.blanketrun.model;

public class AuthChallenge {
    private String contactKey;
    private String otpHash;
    private long expiresAtEpochSec;
    private int attempts;
    private long rateWindowStartEpochSec;
    private int rateRequestCount;
    private String role;
    private String name;
    private String area;
    private String vehicleType;
    private String shelterName;
    private long ttlEpochSec;

    public String getContactKey() {
        return contactKey;
    }

    public void setContactKey(String contactKey) {
        this.contactKey = contactKey;
    }

    public String getOtpHash() {
        return otpHash;
    }

    public void setOtpHash(String otpHash) {
        this.otpHash = otpHash;
    }

    public long getExpiresAtEpochSec() {
        return expiresAtEpochSec;
    }

    public void setExpiresAtEpochSec(long expiresAtEpochSec) {
        this.expiresAtEpochSec = expiresAtEpochSec;
    }

    public int getAttempts() {
        return attempts;
    }

    public void setAttempts(int attempts) {
        this.attempts = attempts;
    }

    public long getRateWindowStartEpochSec() {
        return rateWindowStartEpochSec;
    }

    public void setRateWindowStartEpochSec(long rateWindowStartEpochSec) {
        this.rateWindowStartEpochSec = rateWindowStartEpochSec;
    }

    public int getRateRequestCount() {
        return rateRequestCount;
    }

    public void setRateRequestCount(int rateRequestCount) {
        this.rateRequestCount = rateRequestCount;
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

    public long getTtlEpochSec() {
        return ttlEpochSec;
    }

    public void setTtlEpochSec(long ttlEpochSec) {
        this.ttlEpochSec = ttlEpochSec;
    }
}
