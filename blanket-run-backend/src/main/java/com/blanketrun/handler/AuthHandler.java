package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.FrontendErrorResponse;
import com.blanketrun.dto.RequestOtpDto;
import com.blanketrun.dto.RequestOtpResponseDto;
import com.blanketrun.dto.VerifyOtpDto;
import com.blanketrun.dto.VerifyOtpResponseDto;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.repository.AuditRepository;
import com.blanketrun.repository.AuthRepository;
import com.blanketrun.service.AuditService;
import com.blanketrun.service.AuthService;
import com.blanketrun.service.AwsOtpDeliveryService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;
import com.blanketrun.util.Validator;

public class AuthHandler extends FrontendBaseHandler {
    private static final AuthService DEFAULT_SERVICE = buildDefaultService();

    private final AuthService authService;

    public AuthHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public AuthHandler(AuthService authService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.authService = authService;
    }

    private static AuthService buildDefaultService() {
        var client = DynamoClientFactory.getClient();
        var clock = ClockProvider.systemUtc();
        AuditService auditService = new AuditService(new AuditRepository(client, AppConfig.getAuditTable()), clock);
        AuthRepository authRepo = new AuthRepository(
                client,
                AppConfig.getAuthChallengesTable(),
                AppConfig.getAuthSessionsTable()
        );
        return new AuthService(
                authRepo,
                new AwsOtpDeliveryService(),
                auditService,
                clock,
                AppConfig.getOtpDeliveryMode()
        );
    }

    @Override
    protected boolean requiresAuth(String method, String path) {
        return false;
    }

    @Override
    protected APIGatewayProxyResponseEvent process(APIGatewayProxyRequestEvent request, String method, String path) {
        String normalizedPath = path != null ? path.replaceAll("/+$", "") : "";

        if ("POST".equals(method) && normalizedPath.endsWith("/auth/request-otp")) {
            RequestOtpDto payload = Validator.parseJson(request.getBody(), RequestOtpDto.class);
            RequestOtpResponseDto res = authService.requestOtp(payload);
            return responseBuilder.raw(200, res);
        }

        if ("POST".equals(method) && normalizedPath.endsWith("/auth/verify-otp")) {
            VerifyOtpDto payload = Validator.parseJson(request.getBody(), VerifyOtpDto.class);
            VerifyOtpResponseDto res = authService.verifyOtp(payload);
            return responseBuilder.raw(200, res);
        }

        return responseBuilder.rawError(405, new FrontendErrorResponse(ErrorCode.VALIDATION_ERROR, "Route or method not allowed."));
    }
}
