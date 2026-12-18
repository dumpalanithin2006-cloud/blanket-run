package com.blanketrun.exception;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.util.ResponseBuilder;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

public final class ExceptionMapper {
    private static final Logger LOG = LogManager.getLogger(ExceptionMapper.class);

    private ExceptionMapper() {
    }

    public static APIGatewayProxyResponseEvent toResponse(
            Throwable throwable,
            String requestId,
            String endpoint,
            String resourceId,
            ResponseBuilder responseBuilder) {
        if (throwable instanceof ApiException apiEx) {
            LOG.warn("Request failed requestId={} endpoint={} resourceId={} status={} code={} message={}",
                    requestId, endpoint, resourceId, apiEx.getStatusCode(), apiEx.getErrorCode(), apiEx.getMessage());
            return responseBuilder.error(apiEx.getStatusCode(), apiEx.getErrorCode(), apiEx.getMessage(), requestId);
        }

        LOG.error("Unhandled error requestId={} endpoint={} resourceId={}",
                requestId, endpoint, resourceId, throwable);
        return responseBuilder.error(
                500,
                ErrorCode.INTERNAL_ERROR,
                "An unexpected internal error occurred.",
                requestId
        );
    }
}
