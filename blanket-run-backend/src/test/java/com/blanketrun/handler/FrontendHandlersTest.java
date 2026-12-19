package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.BundleClaimResponseDto;
import com.blanketrun.dto.FrontendShelterRequestDto;
import com.blanketrun.dto.StatsResponseDto;
import com.blanketrun.exception.ConflictException;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.model.Bundle;
import com.blanketrun.model.ItemDonation;
import com.blanketrun.service.AuditService;
import com.blanketrun.service.BundleService;
import com.blanketrun.service.FrontendRequestService;
import com.blanketrun.service.ItemDonationService;
import com.blanketrun.service.StatsService;
import com.blanketrun.util.JsonUtil;
import com.blanketrun.util.ResponseBuilder;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FrontendHandlersTest {
    @Mock
    private ItemDonationService donationService;

    @Mock
    private FrontendRequestService requestService;

    @Mock
    private BundleService bundleService;

    @Mock
    private StatsService statsService;

    @Mock
    private AuditService auditService;

    @Mock
    private Context context;

    private ResponseBuilder responseBuilder;

    @BeforeEach
    void setUp() {
        responseBuilder = new ResponseBuilder("*");
        when(context.getAwsRequestId()).thenReturn("fe-req-1");
    }

    @Test
    void donationsHandler_post_returnsFlatDonationWith201AndCors() throws Exception {
        ItemDonation created = new ItemDonation();
        created.setDonationId("DON-1");
        created.setDonorName("Rahul");
        created.setItemType("Blankets");
        created.setQuantity(20);
        created.setCollectionPoint("RS Puram Community Hall");
        created.setCreatedAt(1700000000000L);

        when(donationService.createDonation(any())).thenReturn(created);

        DonationsHandler handler = new DonationsHandler(donationService, responseBuilder);
        APIGatewayProxyRequestEvent event = new APIGatewayProxyRequestEvent()
                .withHttpMethod("POST")
                .withPath("/donations")
                .withBody("{\"donorName\":\"Rahul\",\"location\":\"RS Puram, Coimbatore\",\"itemType\":\"Blankets\",\"quantity\":20}");

        APIGatewayProxyResponseEvent res = handler.handleRequest(event, context);

        assertThat(res.getStatusCode()).isEqualTo(201);
        assertThat(res.getHeaders()).containsEntry("Access-Control-Allow-Origin", "*");
        JsonNode root = JsonUtil.mapper().readTree(res.getBody());
        assertThat(root.path("donationId").asText()).isEqualTo("DON-1");
        assertThat(root.has("data")).isFalse();
    }

    @Test
    void bundlesHandler_claimConflict_returns409WithAlreadyClaimedAndClaimedBy() throws Exception {
        when(bundleService.claimBundle(eq("BND-1"), any()))
                .thenThrow(new ConflictException(ErrorCode.ALREADY_CLAIMED, "Ravi just claimed this", "Ravi"));

        BundlesHandler handler = new BundlesHandler(bundleService, responseBuilder);
        APIGatewayProxyRequestEvent event = new APIGatewayProxyRequestEvent()
                .withHttpMethod("POST")
                .withPath("/bundles/BND-1/claim")
                .withPathParameters(Map.of("id", "BND-1"))
                .withBody("{\"volunteerName\":\"Arjun\",\"requestToken\":\"tok-1\"}");

        APIGatewayProxyResponseEvent res = handler.handleRequest(event, context);

        assertThat(res.getStatusCode()).isEqualTo(409);
        assertThat(res.getHeaders()).containsEntry("Access-Control-Allow-Origin", "*");
        JsonNode root = JsonUtil.mapper().readTree(res.getBody());
        assertThat(root.path("code").asText()).isEqualTo("ALREADY_CLAIMED");
        assertThat(root.path("claimedBy").asText()).isEqualTo("Ravi");
        assertThat(root.path("message").asText()).isEqualTo("Ravi just claimed this");
    }

    @Test
    void bundlesHandler_claimSuccess_returns200FlatPayload() throws Exception {
        Bundle b = new Bundle();
        b.setBundleId("BND-1");
        b.setStatus("CLAIMED");
        b.setVolunteerName("Ravi");
        b.setHoldExpiresAt(1700000900000L);
        when(bundleService.claimBundle(eq("BND-1"), any()))
                .thenReturn(new BundleClaimResponseDto("BND-1", "Ravi", "CLAIMED", 1700000900000L, b));

        BundlesHandler handler = new BundlesHandler(bundleService, responseBuilder);
        APIGatewayProxyRequestEvent event = new APIGatewayProxyRequestEvent()
                .withHttpMethod("POST")
                .withPath("/bundles/BND-1/claim")
                .withPathParameters(Map.of("id", "BND-1"))
                .withBody("{\"volunteerName\":\"Ravi\",\"requestToken\":\"tok-1\"}");

        APIGatewayProxyResponseEvent res = handler.handleRequest(event, context);

        assertThat(res.getStatusCode()).isEqualTo(200);
        JsonNode root = JsonUtil.mapper().readTree(res.getBody());
        assertThat(root.path("bundleId").asText()).isEqualTo("BND-1");
        assertThat(root.path("status").asText()).isEqualTo("CLAIMED");
        assertThat(root.path("bundle").path("volunteerName").asText()).isEqualTo("Ravi");
    }

    @Test
    void requestsHandler_approval_returns200() throws Exception {
        FrontendShelterRequestDto req = new FrontendShelterRequestDto();
        req.setRequestId("REQ-1");
        req.setApprovalStatus("APPROVED");
        when(requestService.approveRequest(eq("REQ-1"), any())).thenReturn(req);

        RequestsHandler handler = new RequestsHandler(requestService, responseBuilder);
        APIGatewayProxyRequestEvent event = new APIGatewayProxyRequestEvent()
                .withHttpMethod("POST")
                .withPath("/requests/REQ-1/approval")
                .withPathParameters(Map.of("id", "REQ-1"))
                .withBody("{\"approve\":true}");

        APIGatewayProxyResponseEvent res = handler.handleRequest(event, context);

        assertThat(res.getStatusCode()).isEqualTo(200);
        JsonNode root = JsonUtil.mapper().readTree(res.getBody());
        assertThat(root.path("approvalStatus").asText()).isEqualTo("APPROVED");
    }

    @Test
    void statsAndAuditHandlers_return200() {
        when(statsService.getStats()).thenReturn(new StatsResponseDto());
        when(auditService.getAuditLog()).thenReturn(List.of());

        StatsHandler statsHandler = new StatsHandler(statsService, responseBuilder);
        AuditHandler auditHandler = new AuditHandler(auditService, responseBuilder);

        assertThat(statsHandler.handleRequest(new APIGatewayProxyRequestEvent().withHttpMethod("GET").withPath("/stats"), context).getStatusCode()).isEqualTo(200);
        assertThat(auditHandler.handleRequest(new APIGatewayProxyRequestEvent().withHttpMethod("GET").withPath("/audit"), context).getStatusCode()).isEqualTo(200);
    }

    @Test
    void optionsPreflight_returns200WithCors() {
        DonationsHandler handler = new DonationsHandler(donationService, responseBuilder);
        APIGatewayProxyResponseEvent res = handler.handleRequest(
                new APIGatewayProxyRequestEvent().withHttpMethod("OPTIONS").withPath("/donations"), context);
        assertThat(res.getStatusCode()).isEqualTo(200);
        assertThat(res.getHeaders()).containsEntry("Access-Control-Allow-Origin", "*");
    }
}
