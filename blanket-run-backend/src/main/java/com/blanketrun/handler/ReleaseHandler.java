package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.blanketrun.dto.ReleaseRequest;
import com.blanketrun.dto.ReleaseResponse;
import com.blanketrun.repository.PickupRepository;
import com.blanketrun.service.PickupService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;
import com.blanketrun.util.Validator;

public class ReleaseHandler extends BaseHandler {
    private static final PickupService DEFAULT_SERVICE = new PickupService(
            new PickupRepository(DynamoClientFactory.getClient(), AppConfig.getPickupsTable()),
            ClockProvider.systemUtc(),
            AppConfig.getClaimTtlSeconds()
    );

    private final PickupService pickupService;

    public ReleaseHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public ReleaseHandler(PickupService pickupService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.pickupService = pickupService;
    }

    @Override
    protected String getEndpointName() {
        return "POST /release";
    }

    @Override
    protected HandlerResult process(APIGatewayProxyRequestEvent request) {
        ReleaseRequest payload = Validator.parseJson(request.getBody(), ReleaseRequest.class);
        ReleaseResponse response = pickupService.releasePickup(payload);
        return new HandlerResult(response.getPickupId(), responseBuilder.success(200, response));
    }
}
