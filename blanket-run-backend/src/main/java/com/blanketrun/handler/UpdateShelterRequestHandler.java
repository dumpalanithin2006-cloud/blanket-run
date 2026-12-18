package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.blanketrun.dto.UpdateShelterRequestDto;
import com.blanketrun.model.ShelterRequest;
import com.blanketrun.repository.ShelterRequestRepository;
import com.blanketrun.service.ShelterRequestService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;
import com.blanketrun.util.Validator;

public class UpdateShelterRequestHandler extends BaseHandler {
    private static final ShelterRequestService DEFAULT_SERVICE = new ShelterRequestService(
            new ShelterRequestRepository(DynamoClientFactory.getClient(), AppConfig.getShelterRequestsTable()),
            ClockProvider.systemUtc()
    );

    private final ShelterRequestService shelterRequestService;

    public UpdateShelterRequestHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public UpdateShelterRequestHandler(ShelterRequestService shelterRequestService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.shelterRequestService = shelterRequestService;
    }

    @Override
    protected String getEndpointName() {
        return "PUT /shelter-requests/{id}";
    }

    @Override
    protected HandlerResult process(APIGatewayProxyRequestEvent request) {
        String id = Validator.requirePathParam(request.getPathParameters(), "id", Validator.MAX_ID_LENGTH);
        UpdateShelterRequestDto payload = Validator.parseJson(request.getBody(), UpdateShelterRequestDto.class);
        ShelterRequest updated = shelterRequestService.updateShelterRequest(id, payload);
        return new HandlerResult(updated.getId(), responseBuilder.success(200, updated));
    }
}
