
package com.blanketrun.repository;

import com.blanketrun.model.ShelterRequest;
import com.blanketrun.model.ShelterRequestStatus;
import com.blanketrun.model.ShelterUrgency;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.ReturnValue;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanResponse;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemResponse;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class ShelterRequestRepository {
    private final DynamoDbClient dynamoDb;
    private final String tableName;

    public ShelterRequestRepository(DynamoDbClient dynamoDb, String tableName) {
        this.dynamoDb = dynamoDb;
        this.tableName = tableName;
    }

    public List<ShelterRequest> findAll(ShelterRequestStatus statusFilter) {
        List<ShelterRequest> results = new ArrayList<>();
        Map<String, AttributeValue> exclusiveStartKey = null;

        do {
            ScanRequest.Builder scanBuilder = ScanRequest.builder()
                    .tableName(tableName);

            if (statusFilter != null) {
                scanBuilder.filterExpression("#status = :status")
                        .expressionAttributeNames(Map.of("#status", "status"))
                        .expressionAttributeValues(Map.of(
                                ":status", AttributeValue.fromS(statusFilter.name())));
            }

            if (exclusiveStartKey != null && !exclusiveStartKey.isEmpty()) {
                scanBuilder.exclusiveStartKey(exclusiveStartKey);
            }

            ScanResponse response = dynamoDb.scan(scanBuilder.build());

            for (Map<String, AttributeValue> item : response.items()) {
                results.add(fromItem(item));
            }

            exclusiveStartKey = response.hasLastEvaluatedKey()
                    ? response.lastEvaluatedKey() : null;

        } while (exclusiveStartKey != null && !exclusiveStartKey.isEmpty());

        return results;
    }

    public ShelterRequest create(ShelterRequest shelterRequest) {
        Map<String, AttributeValue> item = new HashMap<>();

        item.put("id", AttributeValue.fromS(shelterRequest.getId()));
        item.put("shelterName", AttributeValue.fromS(shelterRequest.getShelterName()));
        item.put("itemNeeded", AttributeValue.fromS(shelterRequest.getItemNeeded()));

        if (shelterRequest.getItemType() != null) {
            item.put("itemType", AttributeValue.fromS(shelterRequest.getItemType()));
        }

        if (shelterRequest.getLocation() != null) {
            item.put("location", AttributeValue.fromS(shelterRequest.getLocation()));
        }

        item.put("quantity", AttributeValue.fromN(
                Integer.toString(shelterRequest.getQuantity())));
        item.put("urgency", AttributeValue.fromS(shelterRequest.getUrgency().name()));
        item.put("status", AttributeValue.fromS(shelterRequest.getStatus().name()));

        if (shelterRequest.getNotes() != null) {
            item.put("notes", AttributeValue.fromS(shelterRequest.getNotes()));
        }

        item.put("createdAt", AttributeValue.fromS(shelterRequest.getCreatedAt()));
        item.put("updatedAt", AttributeValue.fromS(shelterRequest.getUpdatedAt()));

        dynamoDb.putItem(PutItemRequest.builder()
                .tableName(tableName)
                .item(item)
                .conditionExpression("attribute_not_exists(id)")
                .build());

        return shelterRequest;
    }

    // Backward-compatible method for existing callers and tests.
    public ShelterRequest partialUpdate(
            String id,
            String itemNeeded,
            Integer quantity,
            ShelterUrgency urgency,
            ShelterRequestStatus status,
            String notes,
            boolean clearNotes,
            String updatedAtIso) {

        return partialUpdate(
                id,
                itemNeeded,
                null,
                null,
                quantity,
                urgency,
                status,
                notes,
                clearNotes,
                updatedAtIso);
    }

    // Extended method supporting itemType and location.
    public ShelterRequest partialUpdate(
            String id,
            String itemNeeded,
            String itemType,
            String location,
            Integer quantity,
            ShelterUrgency urgency,
            ShelterRequestStatus status,
            String notes,
            boolean clearNotes,
            String updatedAtIso) {

        List<String> setClauses = new ArrayList<>();
        List<String> removeClauses = new ArrayList<>();
        Map<String, String> names = new HashMap<>();
        Map<String, AttributeValue> values = new HashMap<>();

        setClauses.add("updatedAt = :updatedAt");
        values.put(":updatedAt", AttributeValue.fromS(updatedAtIso));

        if (itemNeeded != null) {
            setClauses.add("itemNeeded = :itemNeeded");
            values.put(":itemNeeded", AttributeValue.fromS(itemNeeded));
        }

        if (itemType != null) {
            setClauses.add("itemType = :itemType");
            values.put(":itemType", AttributeValue.fromS(itemType));
        }

        if (location != null) {
            setClauses.add("#location = :location");
            names.put("#location", "location");
            values.put(":location", AttributeValue.fromS(location));
        }

        if (quantity != null) {
            setClauses.add("quantity = :quantity");
            values.put(":quantity", AttributeValue.fromN(Integer.toString(quantity)));
        }

        if (urgency != null) {
            setClauses.add("urgency = :urgency");
            values.put(":urgency", AttributeValue.fromS(urgency.name()));
        }

        if (status != null) {
            setClauses.add("#status = :status");
            names.put("#status", "status");
            values.put(":status", AttributeValue.fromS(status.name()));
        }

        if (clearNotes) {
            removeClauses.add("notes");
        } else if (notes != null) {
            setClauses.add("notes = :notes");
            values.put(":notes", AttributeValue.fromS(notes));
        }

        StringBuilder expression = new StringBuilder("SET ")
                .append(String.join(", ", setClauses));

        if (!removeClauses.isEmpty()) {
            expression.append(" REMOVE ").append(String.join(", ", removeClauses));
        }

        UpdateItemRequest.Builder builder = UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("id", AttributeValue.fromS(id)))
                .updateExpression(expression.toString())
                .conditionExpression("attribute_exists(id)")
                .expressionAttributeValues(values)
                .returnValues(ReturnValue.ALL_NEW);

        if (!names.isEmpty()) {
            builder.expressionAttributeNames(names);
        }

        UpdateItemResponse response = dynamoDb.updateItem(builder.build());

        return fromItem(response.attributes());
    }

    private ShelterRequest fromItem(Map<String, AttributeValue> item) {
        ShelterRequest req = new ShelterRequest();

        req.setId(getString(item, "id"));
        req.setShelterName(getString(item, "shelterName"));
        req.setItemNeeded(getString(item, "itemNeeded"));
        req.setItemType(getString(item, "itemType"));
        req.setLocation(getString(item, "location"));
        req.setQuantity(getInteger(item, "quantity"));

        String urgencyStr = getString(item, "urgency");
        if (urgencyStr != null) {
            req.setUrgency(ShelterUrgency.valueOf(urgencyStr));
        }

        String statusStr = getString(item, "status");
        if (statusStr != null) {
            req.setStatus(ShelterRequestStatus.valueOf(statusStr));
        }

        req.setNotes(getString(item, "notes"));
        req.setCreatedAt(getString(item, "createdAt"));
        req.setUpdatedAt(getString(item, "updatedAt"));

        return req;
    }

    private static String getString(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.s() != null) ? attr.s() : null;
    }

    private static Integer getInteger(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.n() != null)
                ? Integer.parseInt(attr.n()) : null;
    }
}
