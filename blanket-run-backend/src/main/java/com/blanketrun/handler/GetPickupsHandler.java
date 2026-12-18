package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.blanketrun.model.Pickup;
import com.blanketrun.repository.PickupRepository;
import com.blanketrun.service.PickupService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;

import java.util.List;

public class GetPickupsHandler extends BaseHandler {
    private static final PickupService DEFAULT_SERVICE = new PickupService(
            new PickupRepository(DynamoClientFactory.getClient(), AppConfig.getPickupsTable()),
            ClockProvider.systemUtc(),
            AppConfig.getClaimTtlSeconds()
    );

    private final PickupService pickupService;

    public GetPickupsHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public GetPickupsHandler(PickupService pickupService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.pickupService = pickupService;
    }

    @Override
    protected String getEndpointName() {
        return "GET /pickups";
    }

    @Override
    protected HandlerResult process(APIGatewayProxyRequestEvent request) {
        List<Pickup> pickups = pickupService.getAvailablePickups();
        return new HandlerResult("count:" + pickups.size(), responseBuilder.success(200, pickups));
    }
}
