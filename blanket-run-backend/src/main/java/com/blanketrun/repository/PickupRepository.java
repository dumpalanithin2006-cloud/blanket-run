package com.blanketrun.repository;

import com.blanketrun.model.Pickup;
import com.blanketrun.model.PickupStatus;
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

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public class PickupRepository {
    private final DynamoDbClient dynamoDb;
    private final String tableName;

    public PickupRepository(DynamoDbClient dynamoDb, String tableName) {
        this.dynamoDb = dynamoDb;
        this.tableName = tableName;
    }

    public List<Pickup> findAvailableOrExpiredPickups(long nowEpochSeconds) {
        List<Pickup> results = new ArrayList<>();
        Map<String, AttributeValue> exclusiveStartKey = null;

        Map<String, String> names = Map.of("#status", "status");
        Map<String, AttributeValue> values = Map.of(
                ":available", AttributeValue.fromS(PickupStatus.AVAILABLE.name()),
                ":claimed", AttributeValue.fromS(PickupStatus.CLAIMED.name()),
                ":now", AttributeValue.fromN(Long.toString(nowEpochSeconds))
        );

        do {
            ScanRequest.Builder scanBuilder = ScanRequest.builder()
                    .tableName(tableName)
                    .filterExpression("#status = :available OR (#status = :claimed AND claimExpiresAt < :now)")
                    .expressionAttributeNames(names)
                    .expressionAttributeValues(values);

            if (exclusiveStartKey != null && !exclusiveStartKey.isEmpty()) {
                scanBuilder.exclusiveStartKey(exclusiveStartKey);
            }

            ScanResponse response = dynamoDb.scan(scanBuilder.build());
            for (Map<String, AttributeValue> item : response.items()) {
                results.add(fromItem(item));
            }
            exclusiveStartKey = response.hasLastEvaluatedKey() ? response.lastEvaluatedKey() : null;
        } while (exclusiveStartKey != null && !exclusiveStartKey.isEmpty());

        return results;
    }

    public Optional<Pickup> findById(String pickupId) {
        GetItemResponse response = dynamoDb.getItem(GetItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("pickupId", AttributeValue.fromS(pickupId)))
                .consistentRead(true)
                .build());

        if (!response.hasItem() || response.item().isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(fromItem(response.item()));
    }

    public Pickup claimPickup(
            String pickupId,
            String volunteerName,
            long nowEpochSeconds,
            long claimExpiresAtEpochSeconds,
            String nowIso) {
        UpdateItemRequest request = UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("pickupId", AttributeValue.fromS(pickupId)))
                .updateExpression("SET #status = :claimed, claimedBy = :name, claimExpiresAt = :expires, updatedAt = :updatedAt")
                .conditionExpression("attribute_exists(pickupId) AND (#status = :available OR (#status = :claimed AND claimExpiresAt < :now))")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(Map.of(
                        ":claimed", AttributeValue.fromS(PickupStatus.CLAIMED.name()),
                        ":available", AttributeValue.fromS(PickupStatus.AVAILABLE.name()),
                        ":name", AttributeValue.fromS(volunteerName),
                        ":expires", AttributeValue.fromN(Long.toString(claimExpiresAtEpochSeconds)),
                        ":now", AttributeValue.fromN(Long.toString(nowEpochSeconds)),
                        ":updatedAt", AttributeValue.fromS(nowIso)
                ))
                .returnValues(ReturnValue.ALL_NEW)
                .build();

        UpdateItemResponse response = dynamoDb.updateItem(request);
        return fromItem(response.attributes());
    }

    public Pickup confirmPickup(
            String pickupId,
            String volunteerName,
            long nowEpochSeconds,
            String nowIso) {
        UpdateItemRequest request = UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("pickupId", AttributeValue.fromS(pickupId)))
                .updateExpression("SET #status = :confirmed, confirmedAt = :confirmedAt, updatedAt = :updatedAt REMOVE claimExpiresAt")
                .conditionExpression("attribute_exists(pickupId) AND #status = :claimed AND claimedBy = :name AND claimExpiresAt > :now")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(Map.of(
                        ":confirmed", AttributeValue.fromS(PickupStatus.CONFIRMED.name()),
                        ":claimed", AttributeValue.fromS(PickupStatus.CLAIMED.name()),
                        ":name", AttributeValue.fromS(volunteerName),
                        ":now", AttributeValue.fromN(Long.toString(nowEpochSeconds)),
                        ":confirmedAt", AttributeValue.fromS(nowIso),
                        ":updatedAt", AttributeValue.fromS(nowIso)
                ))
                .returnValues(ReturnValue.ALL_NEW)
                .build();

        UpdateItemResponse response = dynamoDb.updateItem(request);
        return fromItem(response.attributes());
    }

    public Pickup releasePickup(
            String pickupId,
            String volunteerName,
            String nowIso) {
        UpdateItemRequest request = UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("pickupId", AttributeValue.fromS(pickupId)))
                .updateExpression("SET #status = :available, updatedAt = :updatedAt REMOVE claimedBy, claimExpiresAt")
                .conditionExpression("attribute_exists(pickupId) AND #status = :claimed AND claimedBy = :name")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(Map.of(
                        ":available", AttributeValue.fromS(PickupStatus.AVAILABLE.name()),
                        ":claimed", AttributeValue.fromS(PickupStatus.CLAIMED.name()),
                        ":name", AttributeValue.fromS(volunteerName),
                        ":updatedAt", AttributeValue.fromS(nowIso)
                ))
                .returnValues(ReturnValue.ALL_NEW)
                .build();

        UpdateItemResponse response = dynamoDb.updateItem(request);
        return fromItem(response.attributes());
    }

    public void save(Pickup pickup) {
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("pickupId", AttributeValue.fromS(pickup.getPickupId()));
        if (pickup.getTitle() != null) {
            item.put("title", AttributeValue.fromS(pickup.getTitle()));
        }
        if (pickup.getDescription() != null) {
            item.put("description", AttributeValue.fromS(pickup.getDescription()));
        }
        if (pickup.getLocation() != null) {
            item.put("location", AttributeValue.fromS(pickup.getLocation()));
        }
        if (pickup.getItems() != null) {
            List<AttributeValue> itemValues = pickup.getItems().stream()
                    .map(AttributeValue::fromS)
                    .toList();
            item.put("items", AttributeValue.fromL(itemValues));
        }
        if (pickup.getQuantity() != null) {
            item.put("quantity", AttributeValue.fromN(Integer.toString(pickup.getQuantity())));
        }
        item.put("status", AttributeValue.fromS(pickup.getStatus().name()));
        if (pickup.getClaimedBy() != null) {
            item.put("claimedBy", AttributeValue.fromS(pickup.getClaimedBy()));
        }
        if (pickup.getClaimExpiresAt() != null) {
            item.put("claimExpiresAt", AttributeValue.fromN(Long.toString(pickup.getClaimExpiresAt())));
        }
        if (pickup.getConfirmedAt() != null) {
            item.put("confirmedAt", AttributeValue.fromS(pickup.getConfirmedAt()));
        }
        if (pickup.getCreatedAt() != null) {
            item.put("createdAt", AttributeValue.fromS(pickup.getCreatedAt()));
        }
        if (pickup.getUpdatedAt() != null) {
            item.put("updatedAt", AttributeValue.fromS(pickup.getUpdatedAt()));
        }

        dynamoDb.putItem(PutItemRequest.builder()
                .tableName(tableName)
                .item(item)
                .build());
    }

    private Pickup fromItem(Map<String, AttributeValue> item) {
        Pickup pickup = new Pickup();
        pickup.setPickupId(getString(item, "pickupId"));
        pickup.setTitle(getString(item, "title"));
        pickup.setDescription(getString(item, "description"));
        pickup.setLocation(getString(item, "location"));

        AttributeValue itemsAttr = item.get("items");
        if (itemsAttr != null && itemsAttr.hasL()) {
            pickup.setItems(itemsAttr.l().stream()
                    .map(AttributeValue::s)
                    .toList());
        }

        pickup.setQuantity(getInteger(item, "quantity"));

        String statusStr = getString(item, "status");
        if (statusStr != null) {
            pickup.setStatus(PickupStatus.valueOf(statusStr));
        }

        pickup.setClaimedBy(getString(item, "claimedBy"));
        pickup.setClaimExpiresAt(getLong(item, "claimExpiresAt"));
        pickup.setConfirmedAt(getString(item, "confirmedAt"));
        pickup.setCreatedAt(getString(item, "createdAt"));
        pickup.setUpdatedAt(getString(item, "updatedAt"));
        return pickup;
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
}
