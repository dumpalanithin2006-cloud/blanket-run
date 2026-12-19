package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.CreateDonationDto;
import com.blanketrun.dto.FrontendErrorResponse;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.model.ItemDonation;
import com.blanketrun.repository.AuditRepository;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.repository.FrontendRequestRepository;
import com.blanketrun.repository.ItemDonationRepository;
import com.blanketrun.service.AuditService;
import com.blanketrun.service.ItemDonationService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import com.blanketrun.util.ResponseBuilder;
import com.blanketrun.util.Validator;

import java.util.List;

public class DonationsHandler extends FrontendBaseHandler {
    private static final ItemDonationService DEFAULT_SERVICE = buildDefaultService();

    private final ItemDonationService donationService;

    public DonationsHandler() {
        this(DEFAULT_SERVICE, new ResponseBuilder());
    }

    public DonationsHandler(ItemDonationService donationService, ResponseBuilder responseBuilder) {
        super(responseBuilder);
        this.donationService = donationService;
    }

    private static ItemDonationService buildDefaultService() {
        var client = DynamoClientFactory.getClient();
        var clock = ClockProvider.systemUtc();
        AuditService auditService = new AuditService(new AuditRepository(client, AppConfig.getAuditTable()), clock);
        return new ItemDonationService(
                new ItemDonationRepository(client, AppConfig.getDonationsTable()),
                new BundleRepository(client, AppConfig.getBundlesTable()),
                new FrontendRequestRepository(client, AppConfig.getShelterRequestsTable()),
                auditService,
                clock
        );
    }

    @Override
    protected APIGatewayProxyResponseEvent process(APIGatewayProxyRequestEvent request, String method, String path) {
        if ("GET".equals(method)) {
            List<ItemDonation> donations = donationService.listDonations();
            return responseBuilder.raw(200, donations);
        }
        if ("POST".equals(method)) {
            CreateDonationDto payload = Validator.parseJson(request.getBody(), CreateDonationDto.class);
            ItemDonation created = donationService.createDonation(payload);
            return responseBuilder.raw(201, created);
        }
        return responseBuilder.rawError(405, new FrontendErrorResponse(ErrorCode.VALIDATION_ERROR, "Method not allowed."));
    }
}
