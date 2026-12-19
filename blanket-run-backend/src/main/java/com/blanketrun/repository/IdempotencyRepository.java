package com.blanketrun.repository;

import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemResponse;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;

import java.util.Map;
import java.util.Optional;

public class IdempotencyRepository {
    private final DynamoDbClient dynamoDb;
    private final String tableName;

    public IdempotencyRepository(DynamoDbClient dynamoDb, String tableName) {
        this.dynamoDb = dynamoDb;
        this.tableName = tableName;
    }

    public Optional<String> findPayload(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        GetItemResponse response = dynamoDb.getItem(GetItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("token", AttributeValue.fromS(token)))
                .consistentRead(true)
                .build());
        if (!response.hasItem() || response.item().isEmpty()) {
            return Optional.empty();
        }
        AttributeValue payload = response.item().get("payload");
        return (payload != null && payload.s() != null) ? Optional.of(payload.s()) : Optional.empty();
    }

    public void savePayload(String token, String payloadJson, long createdAtMs) {
        if (token == null || token.isBlank()) {
            return;
        }
        try {
            dynamoDb.putItem(PutItemRequest.builder()
                    .tableName(tableName)
                    .item(Map.of(
                            "token", AttributeValue.fromS(token),
                            "payload", AttributeValue.fromS(payloadJson),
                            "createdAt", AttributeValue.fromN(Long.toString(createdAtMs))
                    ))
                    .conditionExpression("attribute_not_exists(#token)")
                    .expressionAttributeNames(Map.of("#token", "token"))
                    .build());
        } catch (ConditionalCheckFailedException ignored) {
            // Another request with the same token already persisted the response
        }
    }
}
