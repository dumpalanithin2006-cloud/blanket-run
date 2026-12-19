package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.StatsResponseDto;
import com.blanketrun.repository.AuditRepository;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.repository.FrontendRequestRepository;
import com.blanketrun.repository.IdempotencyRepository;
import com.blanketrun.repository.ItemDonationRepository;
import com.blanketrun.service.AuditService;
import com.blanketrun.service.BundleService;
import com.blanketrun.service.StatsService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;

public class StatsHandler extends FrontendBaseHandler {
    private static final StatsService DEFAULT_SERVICE = buildDefaultService();

    private final StatsService statsService;

    public StatsHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public StatsHandler(StatsService statsService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.statsService = statsService;
    }

    private static StatsService buildDefaultService() {
        var client = DynamoClientFactory.getClient();
        var clock = ClockProvider.systemUtc();
        ItemDonationRepository donationRepo = new ItemDonationRepository(client, AppConfig.getDonationsTable());
        FrontendRequestRepository requestRepo = new FrontendRequestRepository(client, AppConfig.getShelterRequestsTable());
        BundleRepository bundleRepo = new BundleRepository(client, AppConfig.getBundlesTable());
        IdempotencyRepository idempotencyRepo = new IdempotencyRepository(client, AppConfig.getIdempotencyTable());
        AuditService auditService = new AuditService(new AuditRepository(client, AppConfig.getAuditTable()), clock);
        BundleService bundleService = new BundleService(bundleRepo, requestRepo, idempotencyRepo, auditService, clock, AppConfig.getClaimTtlSeconds());
        return new StatsService(donationRepo, requestRepo, bundleRepo, bundleService, clock);
    }

    @Override
    protected APIGatewayProxyResponseEvent process(APIGatewayProxyRequestEvent request, String method, String path) {
        StatsResponseDto stats = statsService.getStats();
        return responseBuilder.raw(200, stats);
    }
}
