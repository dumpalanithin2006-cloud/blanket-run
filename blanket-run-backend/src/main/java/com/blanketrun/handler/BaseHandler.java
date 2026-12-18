package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.exception.ExceptionMapper;
import com.blanketrun.util.ResponseBuilder;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

public abstract class BaseHandler implements RequestHandler<APIGatewayProxyRequestEvent, APIGatewayProxyResponseEvent> {
    private static final Logger LOG = LogManager.getLogger(BaseHandler.class);

    protected final ResponseBuilder responseBuilder;

    protected BaseHandler(ResponseBuilder responseBuilder) {
        this.responseBuilder = responseBuilder;
    }

    @Override
    public APIGatewayProxyResponseEvent handleRequest(APIGatewayProxyRequestEvent input, Context context) {
        String requestId = (context != null && context.getAwsRequestId() != null)
                ? context.getAwsRequestId()
                : "unknown";
        String endpoint = getEndpointName();
        String resourceId = "-";

        try {
            HandlerResult result = process(input != null ? input : new APIGatewayProxyRequestEvent());
            if (result.resourceId() != null && !result.resourceId().isBlank()) {
                resourceId = result.resourceId();
            }
            LOG.info("Request succeeded requestId={} endpoint={} resourceId={} status={}",
                    requestId, endpoint, resourceId, result.response().getStatusCode());
            return result.response();
        } catch (Throwable throwable) {
            return ExceptionMapper.toResponse(throwable, requestId, endpoint, resourceId, responseBuilder);
        }
    }

    protected abstract String getEndpointName();

    protected abstract HandlerResult process(APIGatewayProxyRequestEvent request);

    protected record HandlerResult(String resourceId, APIGatewayProxyResponseEvent response) {
    }
}
