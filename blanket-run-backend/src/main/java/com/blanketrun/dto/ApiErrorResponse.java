package com.blanketrun.dto;

public class ApiErrorResponse {
    private ErrorDetail error;

    public ApiErrorResponse() {
    }

    public ApiErrorResponse(String code, String message, String requestId) {
        this.error = new ErrorDetail(code, message, requestId);
    }

    public ErrorDetail getError() {
        return error;
    }

    public void setError(ErrorDetail error) {
        this.error = error;
    }

    public static class ErrorDetail {
        private String code;
        private String message;
        private String requestId;

        public ErrorDetail() {
        }

        public ErrorDetail(String code, String message, String requestId) {
            this.code = code;
            this.message = message;
            this.requestId = requestId;
        }

        public String getCode() {
            return code;
        }

        public void setCode(String code) {
            this.code = code;
        }

        public String getMessage() {
            return message;
        }

        public void setMessage(String message) {
            this.message = message;
        }

        public String getRequestId() {
            return requestId;
        }

        public void setRequestId(String requestId) {
            this.requestId = requestId;
        }
    }
}
