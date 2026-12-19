package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.model.AuditEntry;
import com.blanketrun.repository.AuditRepository;
import com.blanketrun.service.AuditService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;

import java.util.List;

public class AuditHandler extends FrontendBaseHandler {
    private static final AuditService DEFAULT_SERVICE = new AuditService(
            new AuditRepository(DynamoClientFactory.getClient(), AppConfig.getAuditTable()),
            ClockProvider.systemUtc()
    );

    private final AuditService auditService;

    public AuditHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public AuditHandler(AuditService auditService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.auditService = auditService;
    }

    @Override
    protected APIGatewayProxyResponseEvent process(APIGatewayProxyRequestEvent request, String method, String path) {
        List<AuditEntry> entries = auditService.getAuditLog();
        return responseBuilder.raw(200, entries);
    }
}
