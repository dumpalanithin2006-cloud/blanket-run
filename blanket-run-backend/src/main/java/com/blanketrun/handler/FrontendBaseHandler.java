package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.FrontendErrorResponse;
import com.blanketrun.exception.ApiException;
import com.blanketrun.exception.ConflictException;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.repository.AuditRepository;
import com.blanketrun.repository.AuthRepository;
import com.blanketrun.service.AuditService;
import com.blanketrun.service.AuthService;
import com.blanketrun.service.AuthTokenVerifier;
import com.blanketrun.service.AwsOtpDeliveryService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import java.util.Map;

public abstract class FrontendBaseHandler implements RequestHandler<APIGatewayProxyRequestEvent, APIGatewayProxyResponseEvent> {
    private static final Logger LOG = LogManager.getLogger(FrontendBaseHandler.class);

    protected final ResponseBuilder responseBuilder;
    private final AuthTokenVerifier tokenVerifier;
    private final boolean enforceAuth;

    protected FrontendBaseHandler(ResponseBuilder responseBuilder) {
        this(responseBuilder, defaultTokenVerifier(), AppConfig.isRequireAuth());
    }

    protected FrontendBaseHandler(ResponseBuilder responseBuilder, AuthTokenVerifier tokenVerifier, boolean enforceAuth) {
        this.responseBuilder = responseBuilder;
        this.tokenVerifier = tokenVerifier;
        this.enforceAuth = enforceAuth;
    }

    private static AuthTokenVerifier defaultTokenVerifier() {
        return authHeader -> Holder.DEFAULT_AUTH_SERVICE.verifyBearerToken(authHeader);
    }

    private static final class Holder {
        private static final AuthService DEFAULT_AUTH_SERVICE = buildAuthService();

        private static AuthService buildAuthService() {
            var client = DynamoClientFactory.getClient();
            var clock = ClockProvider.systemUtc();
            return new AuthService(
                    new AuthRepository(client, AppConfig.getAuthChallengesTable(), AppConfig.getAuthSessionsTable()),
                    new AwsOtpDeliveryService(),
                    new AuditService(new AuditRepository(client, AppConfig.getAuditTable()), clock),
                    clock,
                    AppConfig.getOtpDeliveryMode()
            );
        }
    }

    @Override
    public APIGatewayProxyResponseEvent handleRequest(APIGatewayProxyRequestEvent input, Context context) {
        String requestId = (context != null && context.getAwsRequestId() != null)
                ? context.getAwsRequestId()
                : "unknown";
        APIGatewayProxyRequestEvent req = input != null ? input : new APIGatewayProxyRequestEvent();
        String method = req.getHttpMethod() != null ? req.getHttpMethod().toUpperCase() : "GET";
        String path = req.getPath() != null ? req.getPath() : "";

        if ("OPTIONS".equals(method)) {
            return new APIGatewayProxyResponseEvent()
                    .withStatusCode(200)
                    .withHeaders(responseBuilder.corsHeaders())
                    .withBody("");
        }

        try {
            if (requiresAuth(method, path)) {
                String authHeader = extractAuthorizationHeader(req.getHeaders());
                if (enforceAuth || (authHeader != null && !authHeader.isBlank())) {
                    if (tokenVerifier != null) {
                        tokenVerifier.verify(authHeader);
                    }
                }
            }

            APIGatewayProxyResponseEvent response = process(req, method, path);
            LOG.info("Frontend API succeeded requestId={} method={} path={} status={}",
                    requestId, method, path, response.getStatusCode());
            return response;
        } catch (ConflictException ex) {
            LOG.warn("Frontend API conflict requestId={} method={} path={} code={} message={}",
                    requestId, method, path, ex.getErrorCode(), ex.getMessage());
            return responseBuilder.rawError(
                    ex.getStatusCode(),
                    new FrontendErrorResponse(ex.getErrorCode(), ex.getMessage(), ex.getClaimedBy())
            );
        } catch (ApiException ex) {
            LOG.warn("Frontend API error requestId={} method={} path={} status={} code={} message={}",
                    requestId, method, path, ex.getStatusCode(), ex.getErrorCode(), ex.getMessage());
            return responseBuilder.rawError(
                    ex.getStatusCode(),
                    new FrontendErrorResponse(ex.getErrorCode(), ex.getMessage())
            );
        } catch (Throwable throwable) {
            LOG.error("Frontend API unhandled error requestId={} method={} path={}",
                    requestId, method, path, throwable);
            return responseBuilder.rawError(
                    500,
                    new FrontendErrorResponse(ErrorCode.INTERNAL_ERROR, "An unexpected internal error occurred.")
            );
        }
    }

    /**
     * Public by default: GET endpoints and /auth/* endpoints.
     * Protected when REQUIRE_AUTH=true (or when Authorization header is supplied): POST/PUT mutations.
     */
    protected boolean requiresAuth(String method, String path) {
        return "POST".equals(method) || "PUT".equals(method);
    }

    private static String extractAuthorizationHeader(Map<String, String> headers) {
        if (headers == null || headers.isEmpty()) {
            return null;
        }
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if ("authorization".equalsIgnoreCase(entry.getKey())) {
                return entry.getValue();
            }
        }
        return null;
    }

    protected abstract APIGatewayProxyResponseEvent process(
            APIGatewayProxyRequestEvent request,
            String method,
            String path);
}
