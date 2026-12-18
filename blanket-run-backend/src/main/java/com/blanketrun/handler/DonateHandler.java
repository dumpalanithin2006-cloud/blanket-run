package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.blanketrun.dto.DonateRequest;
import com.blanketrun.dto.DonateResponse;
import com.blanketrun.repository.DonationRepository;
import com.blanketrun.service.DonationService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;
import com.blanketrun.util.Validator;

public class DonateHandler extends BaseHandler {
    private static final DonationService DEFAULT_SERVICE = new DonationService(
            new DonationRepository(DynamoClientFactory.getClient(), AppConfig.getDonationsTable()),
            ClockProvider.systemUtc()
    );

    private final DonationService donationService;

    public DonateHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public DonateHandler(DonationService donationService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.donationService = donationService;
    }

    @Override
    protected String getEndpointName() {
        return "POST /donate";
    }

    @Override
    protected HandlerResult process(APIGatewayProxyRequestEvent request) {
        DonateRequest payload = Validator.parseJson(request.getBody(), DonateRequest.class);
        DonateResponse response = donationService.recordDonation(payload);
        return new HandlerResult(response.getDonationId(), responseBuilder.success(201, response));
    }
}
