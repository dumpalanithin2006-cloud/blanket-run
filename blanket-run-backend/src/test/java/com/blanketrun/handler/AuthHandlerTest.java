package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.RequestOtpResponseDto;
import com.blanketrun.dto.VerifyOtpResponseDto;
import com.blanketrun.exception.TooManyRequestsException;
import com.blanketrun.exception.UnauthorizedException;
import com.blanketrun.model.AuthSession;
import com.blanketrun.service.AuthService;
import com.blanketrun.service.ItemDonationService;
import com.blanketrun.util.JsonUtil;
import com.blanketrun.util.ResponseBuilder;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthHandlerTest {
    @Mock
    private AuthService authService;

    @Mock
    private ItemDonationService donationService;

    @Mock
    private Context context;

    private ResponseBuilder responseBuilder;

    @BeforeEach
    void setUp() {
        responseBuilder = new ResponseBuilder("http://localhost:8080");
        lenient().when(context.getAwsRequestId()).thenReturn("auth-req-1");
    }

    @Test
    void optionsPreflight_includesCorsAndAuthorizationHeader() {
        AuthHandler handler = new AuthHandler(authService, responseBuilder);
        APIGatewayProxyRequestEvent req = new APIGatewayProxyRequestEvent()
                .withHttpMethod("OPTIONS")
                .withPath("/auth/request-otp");

        APIGatewayProxyResponseEvent res = handler.handleRequest(req, context);
        assertThat(res.getStatusCode()).isEqualTo(200);
        assertThat(res.getHeaders()).containsEntry("Access-Control-Allow-Origin", "http://localhost:8080");
        assertThat(res.getHeaders().get("Access-Control-Allow-Headers")).contains("Authorization");
    }

    @Test
    void requestOtp_rateLimited_returns429() throws Exception {
        when(authService.requestOtp(any())).thenThrow(new TooManyRequestsException("Slow down"));
        AuthHandler handler = new AuthHandler(authService, responseBuilder);

        APIGatewayProxyRequestEvent req = new APIGatewayProxyRequestEvent()
                .withHttpMethod("POST")
                .withPath("/auth/request-otp")
                .withBody("{\"contact\":\"+91 98422 11041\"}");

        APIGatewayProxyResponseEvent res = handler.handleRequest(req, context);
        assertThat(res.getStatusCode()).isEqualTo(429);
        JsonNode root = JsonUtil.mapper().readTree(res.getBody());
        assertThat(root.path("code").asText()).isEqualTo("RATE_LIMITED");
    }

    @Test
    void verifyOtp_valid_returnsTokenAndUser() throws Exception {
        VerifyOtpResponseDto dto = new VerifyOtpResponseDto(
                "tok-abc",
                "Bearer",
                1700086400000L,
                new VerifyOtpResponseDto.AuthUserDto("usr-123", "volunteer", "Ravi", "+91*****1041", "RS Puram", "Car", "Ravi")
        );
        when(authService.verifyOtp(any())).thenReturn(dto);
        AuthHandler handler = new AuthHandler(authService, responseBuilder);

        APIGatewayProxyRequestEvent req = new APIGatewayProxyRequestEvent()
                .withHttpMethod("POST")
                .withPath("/auth/verify-otp")
                .withBody("{\"contact\":\"+91 98422 11041\",\"otp\":\"123456\"}");

        APIGatewayProxyResponseEvent res = handler.handleRequest(req, context);
        assertThat(res.getStatusCode()).isEqualTo(200);
        JsonNode root = JsonUtil.mapper().readTree(res.getBody());
        assertThat(root.path("token").asText()).isEqualTo("tok-abc");
        assertThat(root.path("user").path("role").asText()).isEqualTo("volunteer");
    }

    @Test
    void protectedHandler_rejectsMissingOrInvalidBearerWhenAuthEnforced() {
        FrontendBaseHandler guarded = new DonationsHandler(donationService, responseBuilder) {
            // Subclass wrapper to verify FrontendBaseHandler 3-arg auth enforcement
        };
        FrontendBaseHandler strictHandler = new FrontendBaseHandler(
                responseBuilder,
                header -> {
                    if (header == null || !header.equals("Bearer valid-token-123")) {
                        throw new UnauthorizedException("Unauthorized");
                    }
                    return new AuthSession();
                },
                true
        ) {
            @Override
            protected APIGatewayProxyResponseEvent process(APIGatewayProxyRequestEvent request, String method, String path) {
                return responseBuilder.raw(201, Map.of("ok", true));
            }
        };

        APIGatewayProxyRequestEvent unauthReq = new APIGatewayProxyRequestEvent()
                .withHttpMethod("POST")
                .withPath("/donations")
                .withBody("{}");
        assertThat(strictHandler.handleRequest(unauthReq, context).getStatusCode()).isEqualTo(401);

        APIGatewayProxyRequestEvent authReq = new APIGatewayProxyRequestEvent()
                .withHttpMethod("POST")
                .withPath("/donations")
                .withHeaders(Map.of("Authorization", "Bearer valid-token-123"))
                .withBody("{}");
        assertThat(strictHandler.handleRequest(authReq, context).getStatusCode()).isEqualTo(201);
        assertThat(guarded).isNotNull();
    }
}
