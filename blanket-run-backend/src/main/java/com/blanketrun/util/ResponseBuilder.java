package com.blanketrun.util;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.ApiErrorResponse;
import com.blanketrun.dto.ApiResponse;
import com.blanketrun.dto.FrontendErrorResponse;

import java.util.LinkedHashMap;
import java.util.Map;

public class ResponseBuilder {
    private final String allowedOrigin;

    public ResponseBuilder() {
        this(AppConfig.getAllowedOrigin());
    }

    public ResponseBuilder(String allowedOrigin) {
        this.allowedOrigin = (allowedOrigin == null || allowedOrigin.isBlank())
                ? AppConfig.DEFAULT_ALLOWED_ORIGIN
                : allowedOrigin;
    }

    public <T> APIGatewayProxyResponseEvent success(int statusCode, T data) {
        return new APIGatewayProxyResponseEvent()
                .withStatusCode(statusCode)
                .withHeaders(corsHeaders())
                .withBody(JsonUtil.toJson(new ApiResponse<>(data)));
    }

    public APIGatewayProxyResponseEvent raw(int statusCode, Object body) {
        return new APIGatewayProxyResponseEvent()
                .withStatusCode(statusCode)
                .withHeaders(corsHeaders())
                .withBody(JsonUtil.toJson(body));
    }

    public APIGatewayProxyResponseEvent rawError(int statusCode, FrontendErrorResponse error) {
        return new APIGatewayProxyResponseEvent()
                .withStatusCode(statusCode)
                .withHeaders(corsHeaders())
                .withBody(JsonUtil.toJson(error));
    }

    public APIGatewayProxyResponseEvent error(int statusCode, String code, String message, String requestId) {
        return new APIGatewayProxyResponseEvent()
                .withStatusCode(statusCode)
                .withHeaders(corsHeaders())
                .withBody(JsonUtil.toJson(new ApiErrorResponse(code, message, requestId)));
    }

    public Map<String, String> corsHeaders() {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Content-Type", "application/json");
        headers.put("Access-Control-Allow-Origin", allowedOrigin);
        headers.put("Access-Control-Allow-Headers", "Content-Type,Authorization");
        headers.put("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS");
        return headers;
    }
}
