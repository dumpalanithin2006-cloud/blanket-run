package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.ApprovalRequestDto;
import com.blanketrun.dto.CreateFrontendRequestDto;
import com.blanketrun.dto.FrontendErrorResponse;
import com.blanketrun.dto.FrontendShelterRequestDto;
import com.blanketrun.dto.UpdateFrontendRequestDto;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.repository.AuditRepository;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.repository.FrontendRequestRepository;
import com.blanketrun.service.AuditService;
import com.blanketrun.service.FrontendRequestService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;
import com.blanketrun.util.Validator;

import java.util.List;

public class RequestsHandler extends FrontendBaseHandler {
    private static final FrontendRequestService DEFAULT_SERVICE = buildDefaultService();

    private final FrontendRequestService requestService;

    public RequestsHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public RequestsHandler(FrontendRequestService requestService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.requestService = requestService;
    }

    private static FrontendRequestService buildDefaultService() {
        var client = DynamoClientFactory.getClient();
        var clock = ClockProvider.systemUtc();
        AuditService auditService = new AuditService(new AuditRepository(client, AppConfig.getAuditTable()), clock);
        return new FrontendRequestService(
                new FrontendRequestRepository(client, AppConfig.getShelterRequestsTable()),
                new BundleRepository(client, AppConfig.getBundlesTable()),
                auditService,
                clock
        );
    }

    @Override
    protected APIGatewayProxyResponseEvent process(APIGatewayProxyRequestEvent request, String method, String path) {
        String normalizedPath = path != null ? path.replaceAll("/+$", "") : "";

        if ("GET".equals(method)) {
            List<FrontendShelterRequestDto> list = requestService.listRequests();
            return responseBuilder.raw(200, list);
        }
        if ("POST".equals(method) && normalizedPath.endsWith("/approval")) {
            String id = Validator.requirePathParam(request.getPathParameters(), "id", Validator.MAX_ID_LENGTH);
            ApprovalRequestDto payload = Validator.parseJson(request.getBody(), ApprovalRequestDto.class);
            FrontendShelterRequestDto updated = requestService.approveRequest(id, payload);
            return responseBuilder.raw(200, updated);
        }
        if ("POST".equals(method)) {
            CreateFrontendRequestDto payload = Validator.parseJson(request.getBody(), CreateFrontendRequestDto.class);
            FrontendShelterRequestDto created = requestService.createRequest(payload);
            return responseBuilder.raw(201, created);
        }
        if ("PUT".equals(method)) {
            String id = Validator.requirePathParam(request.getPathParameters(), "id", Validator.MAX_ID_LENGTH);
            UpdateFrontendRequestDto payload = Validator.parseJson(request.getBody(), UpdateFrontendRequestDto.class);
            FrontendShelterRequestDto updated = requestService.updateRequest(id, payload);
            return responseBuilder.raw(200, updated);
        }

        return responseBuilder.rawError(405, new FrontendErrorResponse(ErrorCode.VALIDATION_ERROR, "Method not allowed."));
    }
}
