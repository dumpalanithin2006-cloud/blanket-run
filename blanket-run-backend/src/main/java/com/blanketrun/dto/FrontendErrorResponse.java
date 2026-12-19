package com.blanketrun.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public class FrontendErrorResponse {
    private String code;
    private String message;
    private String claimedBy;

    public FrontendErrorResponse() {
    }

    public FrontendErrorResponse(String code, String message) {
        this(code, message, null);
    }

    public FrontendErrorResponse(String code, String message, String claimedBy) {
        this.code = code;
        this.message = message;
        this.claimedBy = claimedBy;
    }

    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }

    public String getClaimedBy() { return claimedBy; }
    public void setClaimedBy(String claimedBy) { this.claimedBy = claimedBy; }
}
