package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.blanketrun.dto.ClaimRequest;
import com.blanketrun.dto.ClaimResponse;
import com.blanketrun.repository.PickupRepository;
import com.blanketrun.service.PickupService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;
import com.blanketrun.util.Validator;

public class ClaimHandler extends BaseHandler {
    private static final PickupService DEFAULT_SERVICE = new PickupService(
            new PickupRepository(DynamoClientFactory.getClient(), AppConfig.getPickupsTable()),
            ClockProvider.systemUtc(),
            AppConfig.getClaimTtlSeconds()
    );

    private final PickupService pickupService;

    public ClaimHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public ClaimHandler(PickupService pickupService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.pickupService = pickupService;
    }

    @Override
    protected String getEndpointName() {
        return "POST /claim";
    }

    @Override
    protected HandlerResult process(APIGatewayProxyRequestEvent request) {
        ClaimRequest payload = Validator.parseJson(request.getBody(), ClaimRequest.class);
        ClaimResponse response = pickupService.claimPickup(payload);
        return new HandlerResult(response.getPickupId(), responseBuilder.success(200, response));
    }
}
