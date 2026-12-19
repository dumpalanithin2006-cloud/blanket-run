package com.blanketrun.repository;

import com.blanketrun.model.AuditEntry;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanResponse;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class AuditRepository {
    private static final int MAX_ENTRIES = 100;

    private final DynamoDbClient dynamoDb;
    private final String tableName;

    public AuditRepository(DynamoDbClient dynamoDb, String tableName) {
        this.dynamoDb = dynamoDb;
        this.tableName = tableName;
    }

    public AuditEntry append(AuditEntry entry) {
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("id", AttributeValue.fromS(entry.getId()));
        item.put("type", AttributeValue.fromS(entry.getType()));
        item.put("actor", AttributeValue.fromS(entry.getActor()));
        item.put("message", AttributeValue.fromS(entry.getMessage()));
        item.put("targetId", AttributeValue.fromS(entry.getTargetId() != null ? entry.getTargetId() : ""));
        item.put("timestamp", AttributeValue.fromN(Long.toString(entry.getTimestamp())));

        dynamoDb.putItem(PutItemRequest.builder()
                .tableName(tableName)
                .item(item)
                .build());
        return entry;
    }

    public List<AuditEntry> findRecent() {
        List<AuditEntry> results = new ArrayList<>();
        Map<String, AttributeValue> exclusiveStartKey = null;

        do {
            ScanRequest.Builder scanBuilder = ScanRequest.builder().tableName(tableName);
            if (exclusiveStartKey != null && !exclusiveStartKey.isEmpty()) {
                scanBuilder.exclusiveStartKey(exclusiveStartKey);
            }
            ScanResponse response = dynamoDb.scan(scanBuilder.build());
            for (Map<String, AttributeValue> item : response.items()) {
                results.add(new AuditEntry(
                        getString(item, "id"),
                        getString(item, "type"),
                        getString(item, "actor"),
                        getString(item, "message"),
                        getString(item, "targetId"),
                        getLong(item, "timestamp")
                ));
            }
            exclusiveStartKey = response.hasLastEvaluatedKey() ? response.lastEvaluatedKey() : null;
        } while (exclusiveStartKey != null && !exclusiveStartKey.isEmpty());

        results.sort(Comparator.comparingLong((AuditEntry e) -> e.getTimestamp() != null ? e.getTimestamp() : 0L).reversed());
        if (results.size() > MAX_ENTRIES) {
            return new ArrayList<>(results.subList(0, MAX_ENTRIES));
        }
        return results;
    }

    private static String getString(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.s() != null) ? attr.s() : null;
    }

    private static Long getLong(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.n() != null) ? Long.parseLong(attr.n()) : null;
    }
}
