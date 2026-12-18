package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.blanketrun.dto.CreateShelterRequestDto;
import com.blanketrun.model.ShelterRequest;
import com.blanketrun.repository.ShelterRequestRepository;
import com.blanketrun.service.ShelterRequestService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;
import com.blanketrun.util.Validator;

public class CreateShelterRequestHandler extends BaseHandler {
    private static final ShelterRequestService DEFAULT_SERVICE = new ShelterRequestService(
            new ShelterRequestRepository(DynamoClientFactory.getClient(), AppConfig.getShelterRequestsTable()),
            ClockProvider.systemUtc()
    );

    private final ShelterRequestService shelterRequestService;

    public CreateShelterRequestHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public CreateShelterRequestHandler(ShelterRequestService shelterRequestService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.shelterRequestService = shelterRequestService;
    }

    @Override
    protected String getEndpointName() {
        return "POST /shelter-requests";
    }

    @Override
    protected HandlerResult process(APIGatewayProxyRequestEvent request) {
        CreateShelterRequestDto payload = Validator.parseJson(request.getBody(), CreateShelterRequestDto.class);
        ShelterRequest created = shelterRequestService.createShelterRequest(payload);
        return new HandlerResult(created.getId(), responseBuilder.success(201, created));
    }
}
