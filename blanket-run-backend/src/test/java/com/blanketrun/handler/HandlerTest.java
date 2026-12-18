package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.blanketrun.dto.ClaimResponse;
import com.blanketrun.dto.DonateResponse;
import com.blanketrun.exception.ConflictException;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.model.PickupStatus;
import com.blanketrun.service.DonationService;
import com.blanketrun.service.PickupService;
import com.blanketrun.service.ShelterRequestService;
import com.blanketrun.util.JsonUtil;
import com.blanketrun.util.ResponseBuilder;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HandlerTest {
    @Mock
    private PickupService pickupService;

    @Mock
    private ShelterRequestService shelterRequestService;

    @Mock
    private DonationService donationService;

    @Mock
    private Context context;

    private ResponseBuilder responseBuilder;

    @BeforeEach
    void setUp() {
        responseBuilder = new ResponseBuilder("*");
        when(context.getAwsRequestId()).thenReturn("req-123");
    }

    @Test
    void claimHandler_success_includesDataAndCorsHeaders() throws Exception {
        when(pickupService.claimPickup(any()))
                .thenReturn(new ClaimResponse("pickup-1", PickupStatus.CLAIMED, "Alice", 1700000900L));

        ClaimHandler handler = new ClaimHandler(pickupService, responseBuilder);
        APIGatewayProxyRequestEvent event = new APIGatewayProxyRequestEvent()
                .withBody("{\"pickupId\":\"pickup-1\",\"volunteerName\":\"Alice\"}");

        APIGatewayProxyResponseEvent response = handler.handleRequest(event, context);

        assertThat(response.getStatusCode()).isEqualTo(200);
        assertCorsHeaders(response);
        JsonNode root = JsonUtil.mapper().readTree(response.getBody());
        assertThat(root.path("data").path("pickupId").asText()).isEqualTo("pickup-1");
        assertThat(root.path("data").path("status").asText()).isEqualTo("CLAIMED");
    }

    @Test
    void claimHandler_malformedJson_returns400InvalidJsonWithCorsHeaders() throws Exception {
        ClaimHandler handler = new ClaimHandler(pickupService, responseBuilder);
        APIGatewayProxyRequestEvent event = new APIGatewayProxyRequestEvent().withBody("{not-json");

        APIGatewayProxyResponseEvent response = handler.handleRequest(event, context);

        assertThat(response.getStatusCode()).isEqualTo(400);
        assertCorsHeaders(response);
        JsonNode root = JsonUtil.mapper().readTree(response.getBody());
        assertThat(root.path("error").path("code").asText()).isEqualTo(ErrorCode.INVALID_JSON);
        assertThat(root.path("error").path("requestId").asText()).isEqualTo("req-123");
    }

    @Test
    void claimHandler_conflictException_returns409WithErrorShapeAndCors() throws Exception {
        when(pickupService.claimPickup(any()))
                .thenThrow(new ConflictException(
                        ErrorCode.PICKUP_ALREADY_CLAIMED,
                        "This pickup has already been claimed by another volunteer."));

        ClaimHandler handler = new ClaimHandler(pickupService, responseBuilder);
        APIGatewayProxyRequestEvent event = new APIGatewayProxyRequestEvent()
                .withBody("{\"pickupId\":\"pickup-1\",\"volunteerName\":\"Bob\"}");

        APIGatewayProxyResponseEvent response = handler.handleRequest(event, context);

        assertThat(response.getStatusCode()).isEqualTo(409);
        assertCorsHeaders(response);
        JsonNode root = JsonUtil.mapper().readTree(response.getBody());
        assertThat(root.path("error").path("code").asText()).isEqualTo(ErrorCode.PICKUP_ALREADY_CLAIMED);
        assertThat(root.path("error").path("requestId").asText()).isEqualTo("req-123");
    }

    @Test
    void getPickupsHandler_unexpectedException_returns500WithoutStackTrace() throws Exception {
        when(pickupService.getAvailablePickups()).thenThrow(new RuntimeException("Sensitive DB details"));

        GetPickupsHandler handler = new GetPickupsHandler(pickupService, responseBuilder);
        APIGatewayProxyResponseEvent response = handler.handleRequest(new APIGatewayProxyRequestEvent(), context);

        assertThat(response.getStatusCode()).isEqualTo(500);
        assertCorsHeaders(response);
        assertThat(response.getBody()).doesNotContain("Sensitive DB details");
        JsonNode root = JsonUtil.mapper().readTree(response.getBody());
        assertThat(root.path("error").path("code").asText()).isEqualTo(ErrorCode.INTERNAL_ERROR);
        assertThat(root.path("error").path("requestId").asText()).isEqualTo("req-123");
    }

    @Test
    void updateShelterRequestHandler_emptyBody_returns400WithCors() throws Exception {
        UpdateShelterRequestHandler handler = new UpdateShelterRequestHandler(shelterRequestService, responseBuilder);
        APIGatewayProxyRequestEvent event = new APIGatewayProxyRequestEvent()
                .withPathParameters(Map.of("id", "req-1"))
                .withBody("");

        APIGatewayProxyResponseEvent response = handler.handleRequest(event, context);

        assertThat(response.getStatusCode()).isEqualTo(400);
        assertCorsHeaders(response);
        JsonNode root = JsonUtil.mapper().readTree(response.getBody());
        assertThat(root.path("error").path("code").asText()).isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    @Test
    void donateHandler_returns201() throws Exception {
        when(donationService.recordDonation(any()))
                .thenReturn(new DonateResponse("don-1", new BigDecimal("20.00"), "USD",
                        DonationService.MOCK_CONFIRMATION_MESSAGE));

        DonateHandler handler = new DonateHandler(donationService, responseBuilder);
        APIGatewayProxyRequestEvent event = new APIGatewayProxyRequestEvent()
                .withBody("{\"amount\":20.00,\"donorName\":\"Jane\"}");

        APIGatewayProxyResponseEvent response = handler.handleRequest(event, context);

        assertThat(response.getStatusCode()).isEqualTo(201);
        assertCorsHeaders(response);
        JsonNode root = JsonUtil.mapper().readTree(response.getBody());
        assertThat(root.path("data").path("donationId").asText()).isEqualTo("don-1");
        assertThat(root.path("data").path("currency").asText()).isEqualTo("USD");
    }

    @Test
    void getShelterRequestsHandler_returns200() {
        when(shelterRequestService.listShelterRequests("OPEN")).thenReturn(List.of());
        GetShelterRequestsHandler handler = new GetShelterRequestsHandler(shelterRequestService, responseBuilder);
        APIGatewayProxyRequestEvent event = new APIGatewayProxyRequestEvent()
                .withQueryStringParameters(Map.of("status", "OPEN"));

        APIGatewayProxyResponseEvent response = handler.handleRequest(event, context);
        assertThat(response.getStatusCode()).isEqualTo(200);
        assertCorsHeaders(response);
    }

    private static void assertCorsHeaders(APIGatewayProxyResponseEvent response) {
        assertThat(response.getHeaders())
                .containsEntry("Access-Control-Allow-Origin", "*")
                .containsEntry("Access-Control-Allow-Headers", "Content-Type,Authorization")
                .containsEntry("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS");
    }
}
