package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.BundleClaimRequestDto;
import com.blanketrun.dto.BundleClaimResponseDto;
import com.blanketrun.dto.BundleDeliverRequestDto;
import com.blanketrun.dto.BundleReleaseRequestDto;
import com.blanketrun.dto.DeliveryProofDto;
import com.blanketrun.dto.FrontendErrorResponse;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.model.Bundle;
import com.blanketrun.repository.AuditRepository;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.repository.FrontendRequestRepository;
import com.blanketrun.repository.IdempotencyRepository;
import com.blanketrun.service.AuditService;
import com.blanketrun.service.BundleService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;
import com.blanketrun.util.Validator;

import java.util.List;

public class BundlesHandler extends FrontendBaseHandler {
    private static final BundleService DEFAULT_SERVICE = buildDefaultService();

    private final BundleService bundleService;

    public BundlesHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public BundlesHandler(BundleService bundleService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.bundleService = bundleService;
    }

    private static BundleService buildDefaultService() {
        var client = DynamoClientFactory.getClient();
        var clock = ClockProvider.systemUtc();
        AuditService auditService = new AuditService(new AuditRepository(client, AppConfig.getAuditTable()), clock);
        return new BundleService(
                new BundleRepository(client, AppConfig.getBundlesTable()),
                new FrontendRequestRepository(client, AppConfig.getShelterRequestsTable()),
                new IdempotencyRepository(client, AppConfig.getIdempotencyTable()),
                auditService,
                clock,
                AppConfig.getClaimTtlSeconds()
        );
    }

    @Override
    protected APIGatewayProxyResponseEvent process(APIGatewayProxyRequestEvent request, String method, String path) {
        String normalizedPath = path != null ? path.replaceAll("/+$", "") : "";

        if ("GET".equals(method)) {
            List<Bundle> bundles = bundleService.listBundles();
            return responseBuilder.raw(200, bundles);
        }
        if ("POST".equals(method)) {
            String id = Validator.requirePathParam(request.getPathParameters(), "id", Validator.MAX_ID_LENGTH);
            if (normalizedPath.endsWith("/claim")) {
                BundleClaimRequestDto payload = Validator.parseJson(request.getBody(), BundleClaimRequestDto.class);
                BundleClaimResponseDto result = bundleService.claimBundle(id, payload);
                return responseBuilder.raw(200, result);
            }
            if (normalizedPath.endsWith("/pickup")) {
                Bundle updated = bundleService.confirmPickup(id);
                return responseBuilder.raw(200, updated);
            }
            if (normalizedPath.endsWith("/release")) {
                BundleReleaseRequestDto payload = null;
                if (request.getBody() != null && !request.getBody().isBlank()) {
                    payload = Validator.parseJson(request.getBody(), BundleReleaseRequestDto.class);
                }
                Bundle updated = bundleService.releaseBundle(id, payload != null ? payload.getVolunteerName() : null);
                return responseBuilder.raw(200, updated);
            }
            if (normalizedPath.endsWith("/deliver")) {
                DeliveryProofDto proof = null;
                if (request.getBody() != null && !request.getBody().isBlank()) {
                    BundleDeliverRequestDto payload = Validator.parseJson(request.getBody(), BundleDeliverRequestDto.class);
                    proof = payload != null ? payload.getProof() : null;
                }
                Bundle updated = bundleService.deliverBundle(id, proof);
                return responseBuilder.raw(200, updated);
            }
            if (normalizedPath.endsWith("/proof")) {
                DeliveryProofDto proof = Validator.parseJson(request.getBody(), DeliveryProofDto.class);
                Bundle updated = bundleService.uploadDeliveryProof(id, proof);
                return responseBuilder.raw(200, updated);
            }
            if (normalizedPath.endsWith("/acknowledge")) {
                Bundle updated = bundleService.acknowledgeReview(id);
                return responseBuilder.raw(200, updated);
            }
        }

        return responseBuilder.rawError(405, new FrontendErrorResponse(ErrorCode.VALIDATION_ERROR, "Route or method not allowed."));
    }
}
