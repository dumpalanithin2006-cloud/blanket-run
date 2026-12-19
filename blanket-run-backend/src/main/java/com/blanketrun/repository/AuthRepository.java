package com.blanketrun.repository;

import com.blanketrun.model.AuthChallenge;
import com.blanketrun.model.AuthSession;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.DeleteItemRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemResponse;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

public class AuthRepository {
    private final DynamoDbClient dynamoDb;
    private final String challengesTable;
    private final String sessionsTable;

    public AuthRepository(DynamoDbClient dynamoDb, String challengesTable, String sessionsTable) {
        this.dynamoDb = dynamoDb;
        this.challengesTable = challengesTable;
        this.sessionsTable = sessionsTable;
    }

    public Optional<AuthChallenge> findChallenge(String contactKey) {
        GetItemResponse response = dynamoDb.getItem(GetItemRequest.builder()
                .tableName(challengesTable)
                .key(Map.of("contactKey", AttributeValue.fromS(contactKey)))
                .consistentRead(true)
                .build());
        if (!response.hasItem() || response.item().isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(toChallenge(response.item()));
    }

    public void saveChallenge(AuthChallenge c) {
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("contactKey", AttributeValue.fromS(c.getContactKey()));
        item.put("otpHash", AttributeValue.fromS(c.getOtpHash()));
        item.put("expiresAtEpochSec", AttributeValue.fromN(Long.toString(c.getExpiresAtEpochSec())));
        item.put("attempts", AttributeValue.fromN(Integer.toString(c.getAttempts())));
        item.put("rateWindowStartEpochSec", AttributeValue.fromN(Long.toString(c.getRateWindowStartEpochSec())));
        item.put("rateRequestCount", AttributeValue.fromN(Integer.toString(c.getRateRequestCount())));
        item.put("ttlEpochSec", AttributeValue.fromN(Long.toString(c.getTtlEpochSec())));
        if (c.getRole() != null) item.put("role", AttributeValue.fromS(c.getRole()));
        if (c.getName() != null) item.put("name", AttributeValue.fromS(c.getName()));
        if (c.getArea() != null) item.put("area", AttributeValue.fromS(c.getArea()));
        if (c.getVehicleType() != null) item.put("vehicleType", AttributeValue.fromS(c.getVehicleType()));
        if (c.getShelterName() != null) item.put("shelterName", AttributeValue.fromS(c.getShelterName()));

        dynamoDb.putItem(PutItemRequest.builder()
                .tableName(challengesTable)
                .item(item)
                .build());
    }

    public void incrementAttempts(String contactKey, int nextAttempts) {
        dynamoDb.updateItem(UpdateItemRequest.builder()
                .tableName(challengesTable)
                .key(Map.of("contactKey", AttributeValue.fromS(contactKey)))
                .updateExpression("SET attempts = :att")
                .conditionExpression("attribute_exists(contactKey)")
                .expressionAttributeValues(Map.of(":att", AttributeValue.fromN(Integer.toString(nextAttempts))))
                .build());
    }

    public void deleteChallenge(String contactKey) {
        dynamoDb.deleteItem(DeleteItemRequest.builder()
                .tableName(challengesTable)
                .key(Map.of("contactKey", AttributeValue.fromS(contactKey)))
                .build());
    }

    public void saveSession(AuthSession s) {
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("tokenHash", AttributeValue.fromS(s.getTokenHash()));
        item.put("userId", AttributeValue.fromS(s.getUserId()));
        item.put("role", AttributeValue.fromS(s.getRole()));
        item.put("name", AttributeValue.fromS(s.getName()));
        if (s.getMaskedContact() != null) item.put("maskedContact", AttributeValue.fromS(s.getMaskedContact()));
        if (s.getArea() != null) item.put("area", AttributeValue.fromS(s.getArea()));
        if (s.getVehicleType() != null) item.put("vehicleType", AttributeValue.fromS(s.getVehicleType()));
        if (s.getShelterName() != null) item.put("shelterName", AttributeValue.fromS(s.getShelterName()));
        item.put("createdAtEpochSec", AttributeValue.fromN(Long.toString(s.getCreatedAtEpochSec())));
        item.put("expiresAtEpochSec", AttributeValue.fromN(Long.toString(s.getExpiresAtEpochSec())));
        item.put("ttlEpochSec", AttributeValue.fromN(Long.toString(s.getTtlEpochSec())));

        dynamoDb.putItem(PutItemRequest.builder()
                .tableName(sessionsTable)
                .item(item)
                .build());
    }

    public Optional<AuthSession> findSessionByTokenHash(String tokenHash) {
        GetItemResponse response = dynamoDb.getItem(GetItemRequest.builder()
                .tableName(sessionsTable)
                .key(Map.of("tokenHash", AttributeValue.fromS(tokenHash)))
                .consistentRead(true)
                .build());
        if (!response.hasItem() || response.item().isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(toSession(response.item()));
    }

    private static AuthChallenge toChallenge(Map<String, AttributeValue> item) {
        AuthChallenge c = new AuthChallenge();
        c.setContactKey(getS(item, "contactKey"));
        c.setOtpHash(getS(item, "otpHash"));
        c.setExpiresAtEpochSec(getLong(item, "expiresAtEpochSec"));
        c.setAttempts((int) getLong(item, "attempts"));
        c.setRateWindowStartEpochSec(getLong(item, "rateWindowStartEpochSec"));
        c.setRateRequestCount((int) getLong(item, "rateRequestCount"));
        c.setRole(getS(item, "role"));
        c.setName(getS(item, "name"));
        c.setArea(getS(item, "area"));
        c.setVehicleType(getS(item, "vehicleType"));
        c.setShelterName(getS(item, "shelterName"));
        c.setTtlEpochSec(getLong(item, "ttlEpochSec"));
        return c;
    }

    private static AuthSession toSession(Map<String, AttributeValue> item) {
        AuthSession s = new AuthSession();
        s.setTokenHash(getS(item, "tokenHash"));
        s.setUserId(getS(item, "userId"));
        s.setRole(getS(item, "role"));
        s.setName(getS(item, "name"));
        s.setMaskedContact(getS(item, "maskedContact"));
        s.setArea(getS(item, "area"));
        s.setVehicleType(getS(item, "vehicleType"));
        s.setShelterName(getS(item, "shelterName"));
        s.setCreatedAtEpochSec(getLong(item, "createdAtEpochSec"));
        s.setExpiresAtEpochSec(getLong(item, "expiresAtEpochSec"));
        s.setTtlEpochSec(getLong(item, "ttlEpochSec"));
        return s;
    }

    private static String getS(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.s() != null) ? attr.s() : null;
    }

    private static long getLong(Map<String, AttributeValue> item, String key) {
        AttributeValue attr = item.get(key);
        return (attr != null && attr.n() != null) ? Long.parseLong(attr.n()) : 0L;
    }
}
