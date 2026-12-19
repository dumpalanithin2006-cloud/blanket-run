package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.events.DynamodbEvent;
import com.amazonaws.services.lambda.runtime.events.models.dynamodb.AttributeValue;
import com.amazonaws.services.lambda.runtime.events.models.dynamodb.StreamRecord;
import com.blanketrun.integration.MutableClock;
import com.blanketrun.model.Bundle;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.service.AuditService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ShelterRequestStreamHandlerTest {
    @Mock
    private BundleRepository bundleRepository;

    @Mock
    private AuditService auditService;

    @Mock
    private Context context;

    @Test
    void modifyQuantity_flagsClaimedBundlesNeedsReviewWithPreviousQuantity() {
        MutableClock clock = new MutableClock(Instant.ofEpochSecond(1_700_000_000L));
        Bundle claimed = new Bundle();
        claimed.setBundleId("BND-301");
        claimed.setRequestId("REQ-201");
        claimed.setStatus("CLAIMED");

        Bundle available = new Bundle();
        available.setBundleId("BND-302");
        available.setRequestId("REQ-201");
        available.setStatus("AVAILABLE");

        when(bundleRepository.findAll()).thenReturn(List.of(claimed, available));

        DynamodbEvent.DynamodbStreamRecord rec = new DynamodbEvent.DynamodbStreamRecord();
        rec.setEventName("MODIFY");
        StreamRecord streamRecord = new StreamRecord();
        streamRecord.setOldImage(Map.of(
                "id", new AttributeValue().withS("REQ-201"),
                "quantity", new AttributeValue().withN("50")
        ));
        streamRecord.setNewImage(Map.of(
                "id", new AttributeValue().withS("REQ-201"),
                "shelterName", new AttributeValue().withS("Anbu Shelter"),
                "quantity", new AttributeValue().withN("35"),
                "urgency", new AttributeValue().withS("URGENT")
        ));
        rec.setDynamodb(streamRecord);

        DynamodbEvent event = new DynamodbEvent();
        event.setRecords(List.of(rec));

        ShelterRequestStreamHandler handler = new ShelterRequestStreamHandler(bundleRepository, auditService, clock);
        handler.handleRequest(event, context);

        verify(bundleRepository).flagNeedsReview(eq("BND-301"), eq(50), eq(35), eq("URGENT"), anyLong());
        verify(bundleRepository, never()).flagNeedsReview(eq("BND-302"), eq(50), eq(35), anyString(), anyLong());
        verify(auditService).record(eq("STREAM_NEEDS_REVIEW"), eq("Anbu Shelter"), anyString(), eq("REQ-201"));
    }
}
