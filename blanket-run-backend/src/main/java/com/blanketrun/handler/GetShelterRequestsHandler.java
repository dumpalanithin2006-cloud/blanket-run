package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.blanketrun.model.ShelterRequest;
import com.blanketrun.repository.ShelterRequestRepository;
import com.blanketrun.service.ShelterRequestService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;

import java.util.List;
import java.util.Map;

public class GetShelterRequestsHandler extends BaseHandler {
    private static final ShelterRequestService DEFAULT_SERVICE = new ShelterRequestService(
            new ShelterRequestRepository(DynamoClientFactory.getClient(), AppConfig.getShelterRequestsTable()),
            ClockProvider.systemUtc()
    );

    private final ShelterRequestService shelterRequestService;

    public GetShelterRequestsHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public GetShelterRequestsHandler(ShelterRequestService shelterRequestService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.shelterRequestService = shelterRequestService;
    }

    @Override
    protected String getEndpointName() {
        return "GET /shelter-requests";
    }

    @Override
    protected HandlerResult process(APIGatewayProxyRequestEvent request) {
        Map<String, String> queryParams = request.getQueryStringParameters();
        String status = queryParams != null ? queryParams.get("status") : null;
        List<ShelterRequest> list = shelterRequestService.listShelterRequests(status);
        return new HandlerResult("count:" + list.size(), responseBuilder.success(200, list));
    }
}
