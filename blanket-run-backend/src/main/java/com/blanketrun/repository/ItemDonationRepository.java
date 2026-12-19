package com.blanketrun.repository;

import com.blanketrun.model.ItemDonation;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanResponse;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class ItemDonationRepository {
    private final DynamoDbClient dynamoDb;
    private final String tableName;

    public ItemDonationRepository(DynamoDbClient dynamoDb, String tableName) {
        this.dynamoDb = dynamoDb;
        this.tableName = tableName;
    }

    public ItemDonation create(ItemDonation donation) {
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("donationId", AttributeValue.fromS(donation.getDonationId()));
        item.put("donorName", AttributeValue.fromS(donation.getDonorName()));
        item.put("location", AttributeValue.fromS(donation.getLocation()));
        item.put("itemType", AttributeValue.fromS(donation.getItemType()));
        item.put("quantity", AttributeValue.fromN(Integer.toString(donation.getQuantity())));
        item.put("collectionPoint", AttributeValue.fromS(donation.getCollectionPoint()));
        item.put("createdAtMs", AttributeValue.fromN(Long.toString(donation.getCreatedAt())));
        item.put("createdAt", AttributeValue.fromS(Instant.ofEpochMilli(donation.getCreatedAt()).toString()));

        dynamoDb.putItem(PutItemRequest.builder()
                .tableName(tableName)
                .item(item)
                .conditionExpression("attribute_not_exists(donationId)")
                .build());

        return donation;
    }

    public List<ItemDonation> findAll() {
        List<ItemDonation> results = new ArrayList<>();
        Map<String, AttributeValue> exclusiveStartKey = null;

        do {
            ScanRequest.Builder scanBuilder = ScanRequest.builder()
                    .tableName(tableName)
                    .filterExpression("attribute_exists(itemType)");
            if (exclusiveStartKey != null && !exclusiveStartKey.isEmpty()) {
                scanBuilder.exclusiveStartKey(exclusiveStartKey);
            }

            ScanResponse response = dynamoDb.scan(scanBuilder.build());
            for (Map<String, AttributeValue> item : response.items()) {
                ItemDonation d = fromItem(item);
                if (d != null) {
                    results.add(d);
                }
            }
            exclusiveStartKey = response.hasLastEvaluatedKey() ? response.lastEvaluatedKey() : null;
        } while (exclusiveStartKey != null && !exclusiveStartKey.isEmpty());

        results.sort(Comparator.comparingLong((ItemDonation d) -> d.getCreatedAt() != null ? d.getCreatedAt() : 0L).reversed());
        return results;
    }

    private ItemDonation fromItem(Map<String, AttributeValue> item) {
        String itemType = getString(item, "itemType");
        if (itemType == null || itemType.isBlank()) {
            return null;
        }
        ItemDonation d = new ItemDonation();
        d.setDonationId(getString(item, "donationId"));
        d.setDonorName(getString(item, "donorName"));
        d.setLocation(getString(item, "location"));
        d.setItemType(itemType);
        d.setQuantity(getInteger(item, "quantity"));
        d.setCollectionPoint(getString(item, "collectionPoint"));
        Long createdAtMs = getLong(item, "createdAtMs");
        if (createdAtMs == null) {
            createdAtMs = parseEpochMs(getString(item, "createdAt"));
        }
        d.setCreatedAt(createdAtMs != null ? createdAtMs : 0L);
        return d;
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
