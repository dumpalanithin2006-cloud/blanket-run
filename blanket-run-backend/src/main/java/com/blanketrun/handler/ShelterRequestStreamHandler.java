package com.blanketrun.handler;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.DynamodbEvent;
import com.amazonaws.services.lambda.runtime.events.models.dynamodb.AttributeValue;
import com.blanketrun.model.Bundle;
import com.blanketrun.repository.AuditRepository;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.service.AuditService;
import com.blanketrun.util.AppConfig;
import com.blanketrun.util.ClockProvider;
import com.blanketrun.util.DynamoClientFactory;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import java.time.Clock;
import java.util.List;
import java.util.Map;

/**
 * DynamoDB Streams Lambda reacting to MODIFY events on ShelterRequestsTable.
 * When a shelter request's quantity changes mid-route, flags affected CLAIMED/PICKED_UP
 * bundles with needsReview=true, previousQuantity, and newQuantity.
 */
public class ShelterRequestStreamHandler implements RequestHandler<DynamodbEvent, Void> {
    private static final Logger LOG = LogManager.getLogger(ShelterRequestStreamHandler.class);

    private final BundleRepository bundleRepository;
    private final AuditService auditService;
    private final Clock clock;

    public ShelterRequestStreamHandler() {
        this(defaultBundleRepo(), defaultAuditService(), ClockProvider.systemUtc());
    }

    public ShelterRequestStreamHandler(BundleRepository bundleRepository, AuditService auditService, Clock clock) {
        this.bundleRepository = bundleRepository;
        this.auditService = auditService;
        this.clock = clock;
    }

    private static BundleRepository defaultBundleRepo() {
        return new BundleRepository(DynamoClientFactory.getClient(), AppConfig.getBundlesTable());
    }

    private static AuditService defaultAuditService() {
        return new AuditService(
                new AuditRepository(DynamoClientFactory.getClient(), AppConfig.getAuditTable()),
                ClockProvider.systemUtc()
        );
    }

    @Override
    public Void handleRequest(DynamodbEvent event, Context context) {
        if (event == null || event.getRecords() == null) {
            return null;
        }
        long nowMs = clock.instant().toEpochMilli();
        List<Bundle> allBundles = null;

        for (DynamodbEvent.DynamodbStreamRecord record : event.getRecords()) {
            if (!"MODIFY".equalsIgnoreCase(record.getEventName()) || record.getDynamodb() == null) {
                continue;
            }
            Map<String, AttributeValue> oldImg = record.getDynamodb().getOldImage();
            Map<String, AttributeValue> newImg = record.getDynamodb().getNewImage();
            if (oldImg == null || newImg == null) {
                continue;
            }

            Integer oldQty = parseInt(oldImg.get("quantity"));
            Integer newQty = parseInt(newImg.get("quantity"));
            if (oldQty == null || newQty == null || oldQty.equals(newQty)) {
                continue;
            }

            String requestId = parseStr(newImg.get("requestId"));
            if (requestId == null || requestId.isBlank()) {
                requestId = parseStr(newImg.get("id"));
            }
            if (requestId == null || requestId.isBlank()) {
                continue;
            }

            String urgency = parseStr(newImg.get("urgency"));
            if (urgency == null || urgency.isBlank()) {
                urgency = "MEDIUM";
            }
            String shelterName = parseStr(newImg.get("shelterName"));

            if (allBundles == null) {
                allBundles = bundleRepository.findAll();
            }

            int flagged = 0;
            for (Bundle b : allBundles) {
                if (!requestId.equals(b.getRequestId())) {
                    continue;
                }
                if ("CLAIMED".equalsIgnoreCase(b.getStatus()) || "PICKED_UP".equalsIgnoreCase(b.getStatus())) {
                    bundleRepository.flagNeedsReview(b.getBundleId(), oldQty, newQty, urgency, nowMs);
                    flagged++;
                }
            }

            if (flagged > 0) {
                LOG.info("Stream flagged {} active bundle(s) NeedsReview for requestId={} ({} -> {})",
                        flagged, requestId, oldQty, newQty);
                auditService.record(
                        "STREAM_NEEDS_REVIEW",
                        shelterName != null ? shelterName : "System",
                        String.format("Stream flagged %d active bundle(s) Needs Review for %s (%d -> %d)",
                                flagged, requestId, oldQty, newQty),
                        requestId
                );
            }
        }
        return null;
    }

    private static Integer parseInt(AttributeValue val) {
        if (val == null || val.getN() == null) {
            return null;
        }
        try {
            return Integer.parseInt(val.getN());
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private static String parseStr(AttributeValue val) {
        return (val != null && val.getS() != null) ? val.getS() : null;
    }
}
