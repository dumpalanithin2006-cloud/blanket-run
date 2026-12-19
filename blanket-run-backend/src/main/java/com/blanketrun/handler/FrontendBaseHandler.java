package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.FrontendErrorResponse;
import com.blanketrun.exception.ApiException;
import com.blanketrun.exception.ConflictException;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.util.ResponseBuilder;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

public abstract class FrontendBaseHandler implements RequestHandler<APIGatewayProxyRequestEvent, APIGatewayProxyResponseEvent> {
    private static final Logger LOG = LogManager.getLogger(FrontendBaseHandler.class);

    protected final ResponseBuilder responseBuilder;

    protected FrontendBaseHandler(ResponseBuilder responseBuilder) {
        this.responseBuilder = responseBuilder;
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

    protected abstract APIGatewayProxyResponseEvent process(
            APIGatewayProxyRequestEvent request,
            String method,
            String path);
}
