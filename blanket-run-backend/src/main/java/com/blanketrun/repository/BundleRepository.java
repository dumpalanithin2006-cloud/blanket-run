package com.blanketrun.repository;

import com.blanketrun.model.Bundle;
import com.blanketrun.util.JsonUtil;
import com.fasterxml.jackson.core.type.TypeReference;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemResponse;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.ReturnValue;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanResponse;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemResponse;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public class BundleRepository {
    private final DynamoDbClient dynamoDb;
    private final String tableName;

    public BundleRepository(DynamoDbClient dynamoDb, String tableName) {
        this.dynamoDb = dynamoDb;
        this.tableName = tableName;
    }

    public Bundle create(Bundle bundle) {
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("bundleId", AttributeValue.fromS(bundle.getBundleId()));
        item.put("collectionPoint", AttributeValue.fromS(bundle.getCollectionPoint()));
        item.put("itemType", AttributeValue.fromS(bundle.getItemType()));
        item.put("quantity", AttributeValue.fromN(Integer.toString(bundle.getQuantity())));
        item.put("status", AttributeValue.fromS(bundle.getStatus()));
        if (bundle.getVolunteerName() != null) {
            item.put("volunteerName", AttributeValue.fromS(bundle.getVolunteerName()));
        }
        if (bundle.getHoldExpiresAt() != null) {
            item.put("holdExpiresAt", AttributeValue.fromN(Long.toString(bundle.getHoldExpiresAt())));
        }
        item.put("updatedAt", AttributeValue.fromN(Long.toString(bundle.getUpdatedAt() != null ? bundle.getUpdatedAt() : System.currentTimeMillis())));
        if (bundle.getDistanceKm() != null) {
            item.put("distanceKm", AttributeValue.fromN(Double.toString(bundle.getDistanceKm())));
        }
        if (bundle.getLat() != null) {
            item.put("lat", AttributeValue.fromN(Double.toString(bundle.getLat())));
        }
        if (bundle.getLng() != null) {
            item.put("lng", AttributeValue.fromN(Double.toString(bundle.getLng())));
        }
        if (bundle.getRequestId() != null) {
            item.put("requestId", AttributeValue.fromS(bundle.getRequestId()));
        }
        if (bundle.getShelterName() != null) {
            item.put("shelterName", AttributeValue.fromS(bundle.getShelterName()));
        }
        if (bundle.getShelterLocation() != null) {
            item.put("shelterLocation", AttributeValue.fromS(bundle.getShelterLocation()));
        }
        if (bundle.getUrgency() != null) {
            item.put("urgency", AttributeValue.fromS(bundle.getUrgency()));
        }
        item.put("needsReview", AttributeValue.fromBool(Boolean.TRUE.equals(bundle.getNeedsReview())));
        if (bundle.getPreviousQuantity() != null) {
            item.put("previousQuantity", AttributeValue.fromN(Integer.toString(bundle.getPreviousQuantity())));
        }
        if (bundle.getNewQuantity() != null) {
            item.put("newQuantity", AttributeValue.fromN(Integer.toString(bundle.getNewQuantity())));
        }
        if (bundle.getDeliveryPhoto() != null && !bundle.getDeliveryPhoto().isEmpty()) {
            item.put("deliveryPhotoJson", AttributeValue.fromS(JsonUtil.toJson(bundle.getDeliveryPhoto())));
        }

        dynamoDb.putItem(PutItemRequest.builder()
                .tableName(tableName)
                .item(item)
                .conditionExpression("attribute_not_exists(bundleId)")
                .build());

        return bundle;
    }

    public List<Bundle> findAll() {
        List<Bundle> results = new ArrayList<>();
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

        results.sort(Comparator.comparingLong((Bundle b) -> b.getUpdatedAt() != null ? b.getUpdatedAt() : 0L).reversed());
        return results;
    }

    public Optional<Bundle> findById(String bundleId) {
        GetItemResponse response = dynamoDb.getItem(GetItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("bundleId", AttributeValue.fromS(bundleId)))
                .consistentRead(true)
                .build());
        if (!response.hasItem() || response.item().isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(fromItem(response.item()));
    }

    public Bundle claimBundleAtomic(String bundleId, String volunteerName, long nowMs, long holdExpiresAtMs) {
        UpdateItemResponse response = dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("bundleId", AttributeValue.fromS(bundleId)))
                .updateExpression("SET #status = :claimed, volunteerName = :volunteerName, holdExpiresAt = :expiresAt, updatedAt = :now")
                .conditionExpression("attribute_exists(bundleId) AND (#status = :available OR (#status = :claimed AND holdExpiresAt <= :now))")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(Map.of(
                        ":claimed", AttributeValue.fromS("CLAIMED"),
                        ":available", AttributeValue.fromS("AVAILABLE"),
                        ":volunteerName", AttributeValue.fromS(volunteerName),
                        ":expiresAt", AttributeValue.fromN(Long.toString(holdExpiresAtMs)),
                        ":now", AttributeValue.fromN(Long.toString(nowMs))
                ))
                .returnValues(ReturnValue.ALL_NEW)
                .build());
        return fromItem(response.attributes());
    }

    public boolean releaseIfExpired(String bundleId, long nowMs) {
        try {
            dynamoDb.updateItem(UpdateItemRequest.builder()
                    .tableName(tableName)
                    .key(Map.of("bundleId", AttributeValue.fromS(bundleId)))
                    .updateExpression("SET #status = :available, needsReview = :false, updatedAt = :now REMOVE volunteerName, holdExpiresAt")
                    .conditionExpression("attribute_exists(bundleId) AND #status = :claimed AND holdExpiresAt <= :now")
                    .expressionAttributeNames(Map.of("#status", "status"))
                    .expressionAttributeValues(Map.of(
                            ":available", AttributeValue.fromS("AVAILABLE"),
                            ":claimed", AttributeValue.fromS("CLAIMED"),
                            ":false", AttributeValue.fromBool(false),
                            ":now", AttributeValue.fromN(Long.toString(nowMs))
                    ))
                    .build());
            return true;
        } catch (ConditionalCheckFailedException ex) {
            return false;
        }
    }

    public Bundle markPickedUp(String bundleId, long nowMs) {
        UpdateItemResponse response = dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("bundleId", AttributeValue.fromS(bundleId)))
                .updateExpression("SET #status = :pickedUp, updatedAt = :now REMOVE holdExpiresAt")
                .conditionExpression("attribute_exists(bundleId) AND #status = :claimed")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(Map.of(
                        ":pickedUp", AttributeValue.fromS("PICKED_UP"),
                        ":claimed", AttributeValue.fromS("CLAIMED"),
                        ":now", AttributeValue.fromN(Long.toString(nowMs))
                ))
                .returnValues(ReturnValue.ALL_NEW)
                .build());
        return fromItem(response.attributes());
    }

    public Bundle markDelivered(String bundleId, long nowMs) {
        return markDelivered(bundleId, null, nowMs);
    }

    public Bundle markDelivered(String bundleId, Map<String, Object> deliveryPhoto, long nowMs) {
        Map<String, AttributeValue> values = new HashMap<>();
        values.put(":delivered", AttributeValue.fromS("DELIVERED"));
        values.put(":pickedUp", AttributeValue.fromS("PICKED_UP"));
        values.put(":claimed", AttributeValue.fromS("CLAIMED"));
        values.put(":false", AttributeValue.fromBool(false));
        values.put(":now", AttributeValue.fromN(Long.toString(nowMs)));

        String updateExpr = "SET #status = :delivered, needsReview = :false, updatedAt = :now REMOVE holdExpiresAt";
        if (deliveryPhoto != null && !deliveryPhoto.isEmpty()) {
            updateExpr = "SET #status = :delivered, needsReview = :false, updatedAt = :now, deliveryPhotoJson = :photo REMOVE holdExpiresAt";
            values.put(":photo", AttributeValue.fromS(JsonUtil.toJson(deliveryPhoto)));
        }

        UpdateItemResponse response = dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("bundleId", AttributeValue.fromS(bundleId)))
                .updateExpression(updateExpr)
                .conditionExpression("attribute_exists(bundleId) AND (#status = :pickedUp OR #status = :claimed)")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(values)
                .returnValues(ReturnValue.ALL_NEW)
                .build());
        return fromItem(response.attributes());
    }

    public Bundle releaseBundle(String bundleId, long nowMs) {
        UpdateItemResponse response = dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("bundleId", AttributeValue.fromS(bundleId)))
                .updateExpression("SET #status = :available, needsReview = :false, updatedAt = :now REMOVE volunteerName, holdExpiresAt")
                .conditionExpression("attribute_exists(bundleId) AND #status = :claimed")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(Map.of(
                        ":available", AttributeValue.fromS("AVAILABLE"),
                        ":claimed", AttributeValue.fromS("CLAIMED"),
                        ":false", AttributeValue.fromBool(false),
                        ":now", AttributeValue.fromN(Long.toString(nowMs))
                ))
                .returnValues(ReturnValue.ALL_NEW)
                .build());
        return fromItem(response.attributes());
    }

    public Bundle saveDeliveryPhoto(String bundleId, Map<String, Object> deliveryPhoto, long nowMs) {
        UpdateItemResponse response = dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("bundleId", AttributeValue.fromS(bundleId)))
                .updateExpression("SET deliveryPhotoJson = :photo, updatedAt = :now")
                .conditionExpression("attribute_exists(bundleId)")
                .expressionAttributeValues(Map.of(
                        ":photo", AttributeValue.fromS(JsonUtil.toJson(deliveryPhoto)),
                        ":now", AttributeValue.fromN(Long.toString(nowMs))
                ))
                .returnValues(ReturnValue.ALL_NEW)
                .build());
        return fromItem(response.attributes());
    }

    public Bundle acknowledgeReview(String bundleId, long nowMs) {
        UpdateItemResponse response = dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("bundleId", AttributeValue.fromS(bundleId)))
                .updateExpression("SET needsReview = :false, updatedAt = :now")
                .conditionExpression("attribute_exists(bundleId)")
                .expressionAttributeValues(Map.of(
                        ":false", AttributeValue.fromBool(false),
                        ":now", AttributeValue.fromN(Long.toString(nowMs))
                ))
                .returnValues(ReturnValue.ALL_NEW)
                .build());
        return fromItem(response.attributes());
    }

    public void flagNeedsReview(String bundleId, int previousQty, int newQty, String urgency, long nowMs) {
        dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("bundleId", AttributeValue.fromS(bundleId)))
                .updateExpression("SET needsReview = :true, previousQuantity = :prev, newQuantity = :next, urgency = :urgency, updatedAt = :now")
                .conditionExpression("attribute_exists(bundleId)")
                .expressionAttributeValues(Map.of(
                        ":true", AttributeValue.fromBool(true),
                        ":prev", AttributeValue.fromN(Integer.toString(previousQty)),
                        ":next", AttributeValue.fromN(Integer.toString(newQty)),
                        ":urgency", AttributeValue.fromS(urgency),
                        ":now", AttributeValue.fromN(Long.toString(nowMs))
                ))
                .build());
    }

    public void updateUrgency(String bundleId, String urgency, long nowMs) {
        dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("bundleId", AttributeValue.fromS(bundleId)))
                .updateExpression("SET urgency = :urgency, updatedAt = :now")
                .conditionExpression("attribute_exists(bundleId)")
                .expressionAttributeValues(Map.of(
                        ":urgency", AttributeValue.fromS(urgency),
                        ":now", AttributeValue.fromN(Long.toString(nowMs))
                ))
                .build());
    }

    private Bundle fromItem(Map<String, AttributeValue> item) {
        Bundle b = new Bundle();
        b.setBundleId(getString(item, "bundleId"));
        b.setCollectionPoint(getString(item, "collectionPoint"));
        b.setItemType(getString(item, "itemType"));
        b.setQuantity(getInteger(item, "quantity"));
        b.setStatus(getString(item, "status"));
        b.setVolunteerName(getString(item, "volunteerName"));
        b.setHoldExpiresAt(getLong(item, "holdExpiresAt"));
        b.setUpdatedAt(getLong(item, "updatedAt"));
        b.setDistanceKm(getDouble(item, "distanceKm"));
        b.setLat(getDouble(item, "lat"));
        b.setLng(getDouble(item, "lng"));
        b.setRequestId(getString(item, "requestId"));
        b.setShelterName(getString(item, "shelterName"));
        b.setShelterLocation(getString(item, "shelterLocation"));
        b.setUrgency(getString(item, "urgency"));
        b.setNeedsReview(getBoolean(item, "needsReview"));
        b.setPreviousQuantity(getInteger(item, "previousQuantity"));
        b.setNewQuantity(getInteger(item, "newQuantity"));
        String photoJson = getString(item, "deliveryPhotoJson");
        if (photoJson != null && !photoJson.isBlank()) {
            try {
                Map<String, Object> photo = JsonUtil.mapper().readValue(
                        photoJson, new TypeReference<Map<String, Object>>() {});
                b.setDeliveryPhoto(photo);
            } catch (Exception ignored) {
            }
        }
        return b;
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
}
