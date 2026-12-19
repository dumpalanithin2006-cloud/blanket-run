package com.blanketrun.repository;

import com.blanketrun.dto.FrontendShelterRequestDto;
import com.blanketrun.util.JsonUtil;
import com.fasterxml.jackson.core.type.TypeReference;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemResponse;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.ReturnValue;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanResponse;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemResponse;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public class FrontendRequestRepository {
    private final DynamoDbClient dynamoDb;
    private final String tableName;

    public FrontendRequestRepository(DynamoDbClient dynamoDb, String tableName) {
        this.dynamoDb = dynamoDb;
        this.tableName = tableName;
    }

    public FrontendShelterRequestDto create(FrontendShelterRequestDto req) {
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("id", AttributeValue.fromS(req.getRequestId()));
        item.put("requestId", AttributeValue.fromS(req.getRequestId()));
        item.put("shelterName", AttributeValue.fromS(req.getShelterName()));
        item.put("itemNeeded", AttributeValue.fromS(req.getItemType()));
        item.put("itemType", AttributeValue.fromS(req.getItemType()));
        item.put("location", AttributeValue.fromS(req.getLocation()));
        item.put("quantity", AttributeValue.fromN(Integer.toString(req.getQuantity())));
        item.put("needsReview", AttributeValue.fromBool(Boolean.TRUE.equals(req.getNeedsReview())));
        item.put("approvalStatus", AttributeValue.fromS(req.getApprovalStatus()));
        item.put("urgency", AttributeValue.fromS(req.getUrgency()));
        item.put("status", AttributeValue.fromS(req.getStatus()));
        item.put("fulfilledQuantity", AttributeValue.fromN(Integer.toString(req.getFulfilledQuantity() != null ? req.getFulfilledQuantity() : 0)));
        if (req.getLat() != null) {
            item.put("lat", AttributeValue.fromN(Double.toString(req.getLat())));
        }
        if (req.getLng() != null) {
            item.put("lng", AttributeValue.fromN(Double.toString(req.getLng())));
        }
        if (req.getPreviousQuantity() != null) {
            item.put("previousQuantity", AttributeValue.fromN(Integer.toString(req.getPreviousQuantity())));
        }
        if (req.getComplianceProfile() != null && !req.getComplianceProfile().isEmpty()) {
            item.put("complianceProfileJson", AttributeValue.fromS(JsonUtil.toJson(req.getComplianceProfile())));
        }
        long createdAtMs = req.getCreatedAt() != null ? req.getCreatedAt() : System.currentTimeMillis();
        long updatedAtMs = req.getUpdatedAt() != null ? req.getUpdatedAt() : createdAtMs;
        item.put("createdAtMs", AttributeValue.fromN(Long.toString(createdAtMs)));
        item.put("updatedAtMs", AttributeValue.fromN(Long.toString(updatedAtMs)));
        item.put("createdAt", AttributeValue.fromS(Instant.ofEpochMilli(createdAtMs).toString()));
        item.put("updatedAt", AttributeValue.fromS(Instant.ofEpochMilli(updatedAtMs).toString()));

        dynamoDb.putItem(PutItemRequest.builder()
                .tableName(tableName)
                .item(item)
                .conditionExpression("attribute_not_exists(id)")
                .build());

        return req;
    }

    public List<FrontendShelterRequestDto> findAll() {
        List<FrontendShelterRequestDto> results = new ArrayList<>();
        Map<String, AttributeValue> exclusiveStartKey = null;

        do {
            ScanRequest.Builder scanBuilder = ScanRequest.builder().tableName(tableName);
            if (exclusiveStartKey != null && !exclusiveStartKey.isEmpty()) {
                scanBuilder.exclusiveStartKey(exclusiveStartKey);
            }
            ScanResponse response = dynamoDb.scan(scanBuilder.build());
            for (Map<String, AttributeValue> item : response.items()) {
                results.add(fromItem(item));
            }
            exclusiveStartKey = response.hasLastEvaluatedKey() ? response.lastEvaluatedKey() : null;
        } while (exclusiveStartKey != null && !exclusiveStartKey.isEmpty());

        results.sort(Comparator.comparingLong((FrontendShelterRequestDto r) -> r.getCreatedAt() != null ? r.getCreatedAt() : 0L).reversed());
        return results;
    }

    public Optional<FrontendShelterRequestDto> findById(String requestId) {
        GetItemResponse response = dynamoDb.getItem(GetItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("id", AttributeValue.fromS(requestId)))
                .consistentRead(true)
                .build());
        if (!response.hasItem() || response.item().isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(fromItem(response.item()));
    }

    public FrontendShelterRequestDto updateRequest(
            String requestId,
            Integer previousQuantity,
            Integer quantity,
            Boolean needsReview,
            String urgency,
            String status,
            long updatedAtMs) {
        List<String> setClauses = new ArrayList<>();
        Map<String, String> names = new HashMap<>();
        Map<String, AttributeValue> values = new HashMap<>();

        setClauses.add("updatedAtMs = :updatedAtMs");
        values.put(":updatedAtMs", AttributeValue.fromN(Long.toString(updatedAtMs)));
        setClauses.add("updatedAt = :updatedAt");
        values.put(":updatedAt", AttributeValue.fromS(Instant.ofEpochMilli(updatedAtMs).toString()));

        if (previousQuantity != null) {
            setClauses.add("previousQuantity = :prevQty");
            values.put(":prevQty", AttributeValue.fromN(Integer.toString(previousQuantity)));
        }
        if (quantity != null) {
            setClauses.add("quantity = :qty");
            values.put(":qty", AttributeValue.fromN(Integer.toString(quantity)));
        }
        if (needsReview != null) {
            setClauses.add("needsReview = :needsReview");
            values.put(":needsReview", AttributeValue.fromBool(needsReview));
        }
        if (urgency != null) {
            setClauses.add("urgency = :urgency");
            values.put(":urgency", AttributeValue.fromS(urgency));
        }
        if (status != null) {
            setClauses.add("#status = :status");
            names.put("#status", "status");
            values.put(":status", AttributeValue.fromS(status));
        }

        UpdateItemRequest.Builder builder = UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("id", AttributeValue.fromS(requestId)))
                .updateExpression("SET " + String.join(", ", setClauses))
                .conditionExpression("attribute_exists(id)")
                .expressionAttributeValues(values)
                .returnValues(ReturnValue.ALL_NEW);

        if (!names.isEmpty()) {
            builder.expressionAttributeNames(names);
        }

        UpdateItemResponse response = dynamoDb.updateItem(builder.build());
        return fromItem(response.attributes());
    }

    public FrontendShelterRequestDto updateApproval(String requestId, String approvalStatus, long updatedAtMs) {
        UpdateItemResponse response = dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("id", AttributeValue.fromS(requestId)))
                .updateExpression("SET approvalStatus = :approval, updatedAtMs = :updatedAtMs, updatedAt = :updatedAt")
                .conditionExpression("attribute_exists(id)")
                .expressionAttributeValues(Map.of(
                        ":approval", AttributeValue.fromS(approvalStatus),
                        ":updatedAtMs", AttributeValue.fromN(Long.toString(updatedAtMs)),
                        ":updatedAt", AttributeValue.fromS(Instant.ofEpochMilli(updatedAtMs).toString())
                ))
                .returnValues(ReturnValue.ALL_NEW)
                .build());
        return fromItem(response.attributes());
    }

    public FrontendShelterRequestDto incrementFulfilled(String requestId, int deltaQty, long updatedAtMs) {
        UpdateItemResponse added = dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("id", AttributeValue.fromS(requestId)))
                .updateExpression("SET fulfilledQuantity = if_not_exists(fulfilledQuantity, :zero) + :delta, updatedAtMs = :updatedAtMs, updatedAt = :updatedAt")
                .conditionExpression("attribute_exists(id)")
                .expressionAttributeValues(Map.of(
                        ":zero", AttributeValue.fromN("0"),
                        ":delta", AttributeValue.fromN(Integer.toString(deltaQty)),
                        ":updatedAtMs", AttributeValue.fromN(Long.toString(updatedAtMs)),
                        ":updatedAt", AttributeValue.fromS(Instant.ofEpochMilli(updatedAtMs).toString())
                ))
                .returnValues(ReturnValue.ALL_NEW)
                .build());

        FrontendShelterRequestDto updated = fromItem(added.attributes());
        String nextStatus = computeStatus(updated.getQuantity(), updated.getFulfilledQuantity());
        if (!nextStatus.equals(updated.getStatus())) {
            return updateRequest(requestId, null, null, null, null, nextStatus, updatedAtMs);
        }
        return updated;
    }

    public static String computeStatus(Integer quantity, Integer fulfilledQuantity) {
        int qty = quantity != null ? quantity : 0;
        int fulfilled = fulfilledQuantity != null ? fulfilledQuantity : 0;
        if (qty > 0 && fulfilled >= qty) {
            return "FULFILLED";
        }
        if (fulfilled > 0) {
            return "PARTIALLY_FULFILLED";
        }
        return "OPEN";
    }

    private FrontendShelterRequestDto fromItem(Map<String, AttributeValue> item) {
        FrontendShelterRequestDto dto = new FrontendShelterRequestDto();
        String id = getString(item, "requestId");
        if (id == null || id.isBlank()) {
            id = getString(item, "id");
        }
        dto.setRequestId(id);
        dto.setShelterName(getString(item, "shelterName"));
        dto.setLocation(getString(item, "location") != null ? getString(item, "location") : "Coimbatore");
        String itemType = getString(item, "itemType");
        if (itemType == null || itemType.isBlank()) {
            String needed = getString(item, "itemNeeded");
            itemType = (needed != null && needed.toLowerCase().contains("jacket")) ? "Jackets" : "Blankets";
        }
        dto.setItemType(itemType);
        dto.setQuantity(getInteger(item, "quantity") != null ? getInteger(item, "quantity") : 0);
        dto.setPreviousQuantity(getInteger(item, "previousQuantity"));
        dto.setNeedsReview(getBoolean(item, "needsReview"));
        String approvalStatus = getString(item, "approvalStatus");
        dto.setApprovalStatus(approvalStatus != null ? approvalStatus : "PENDING");
        String urgency = getString(item, "urgency");
        dto.setUrgency("HIGH".equalsIgnoreCase(urgency) ? "URGENT" : (urgency != null ? urgency : "MEDIUM"));
        String status = getString(item, "status");
        dto.setStatus(status != null ? status : "OPEN");
        dto.setFulfilledQuantity(getInteger(item, "fulfilledQuantity") != null ? getInteger(item, "fulfilledQuantity") : 0);
        dto.setLat(getDouble(item, "lat") != null ? getDouble(item, "lat") : 11.0085);
        dto.setLng(getDouble(item, "lng") != null ? getDouble(item, "lng") : 76.9510);

        String complianceJson = getString(item, "complianceProfileJson");
        if (complianceJson != null && !complianceJson.isBlank()) {
            try {
                Map<String, Object> profile = JsonUtil.mapper().readValue(
                        complianceJson, new TypeReference<Map<String, Object>>() {});
                dto.setComplianceProfile(profile);
            } catch (Exception ignored) {
            }
        }

        Long createdMs = getLong(item, "createdAtMs");
        if (createdMs == null) {
            createdMs = parseEpochMs(getString(item, "createdAt"));
        }
        Long updatedMs = getLong(item, "updatedAtMs");
        if (updatedMs == null) {
            updatedMs = parseEpochMs(getString(item, "updatedAt"));
        }
        dto.setCreatedAt(createdMs != null ? createdMs : 0L);
        dto.setUpdatedAt(updatedMs != null ? updatedMs : dto.getCreatedAt());
        return dto;
    }

    private static String getString(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.s() != null) ? attr.s() : null;
    }

    private static Integer getInteger(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.n() != null) ? Integer.parseInt(attr.n()) : null;
    }

    private static Long getLong(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.n() != null) ? Long.parseLong(attr.n()) : null;
    }

    private static Double getDouble(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.n() != null) ? Double.parseDouble(attr.n()) : null;
    }

    private static Boolean getBoolean(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.bool() != null) ? attr.bool() : Boolean.FALSE;
    }

    private static Long parseEpochMs(String iso) {
        if (iso == null || iso.isBlank()) {
            return null;
        }
        try {
            return Instant.parse(iso).toEpochMilli();
        } catch (Exception ex) {
            return null;
        }
    }
}
