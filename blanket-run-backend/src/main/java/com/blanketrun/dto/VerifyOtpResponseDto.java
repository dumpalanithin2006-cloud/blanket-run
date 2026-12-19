package com.blanketrun.dto;

public class VerifyOtpResponseDto {
    private String token;
    private String tokenType;
    private long expiresAt;
    private AuthUserDto user;

    public VerifyOtpResponseDto() {
    }

    public VerifyOtpResponseDto(String token, String tokenType, long expiresAt, AuthUserDto user) {
        this.token = token;
        this.tokenType = tokenType;
        this.expiresAt = expiresAt;
        this.user = user;
    }

    public String getToken() {
        return token;
    }

    public void setToken(String token) {
        this.token = token;
    }

    public String getTokenType() {
        return tokenType;
    }

    public void setTokenType(String tokenType) {
        this.tokenType = tokenType;
    }

    public long getExpiresAt() {
        return expiresAt;
    }

    public void setExpiresAt(long expiresAt) {
        this.expiresAt = expiresAt;
    }

    public AuthUserDto getUser() {
        return user;
    }

    public void setUser(AuthUserDto user) {
        this.user = user;
    }

    public static class AuthUserDto {
        private String userId;
        private String role;
        private String name;
        private String maskedContact;
        private String area;
        private String vehicleType;
        private String shelterName;

        public AuthUserDto() {
        }

        public AuthUserDto(String userId, String role, String name, String maskedContact, String area, String vehicleType, String shelterName) {
            this.userId = userId;
            this.role = role;
            this.name = name;
            this.maskedContact = maskedContact;
            this.area = area;
            this.vehicleType = vehicleType;
            this.shelterName = shelterName;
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
    }
}
