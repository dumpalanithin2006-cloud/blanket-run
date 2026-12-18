package com.blanketrun.repository;

import com.blanketrun.model.Donation;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;

import java.util.HashMap;
import java.util.Map;

public class DonationRepository {
    private final DynamoDbClient dynamoDb;
    private final String tableName;

    public DonationRepository(DynamoDbClient dynamoDb, String tableName) {
        this.dynamoDb = dynamoDb;
        this.tableName = tableName;
    }

    public Donation create(Donation donation) {
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("donationId", AttributeValue.fromS(donation.getDonationId()));
        if (donation.getDonorName() != null) {
            item.put("donorName", AttributeValue.fromS(donation.getDonorName()));
        }
        item.put("amount", AttributeValue.fromN(donation.getAmount().toPlainString()));
        item.put("currency", AttributeValue.fromS(donation.getCurrency()));
        if (donation.getMessage() != null) {
            item.put("message", AttributeValue.fromS(donation.getMessage()));
        }
        item.put("createdAt", AttributeValue.fromS(donation.getCreatedAt()));

        dynamoDb.putItem(PutItemRequest.builder()
                .tableName(tableName)
                .item(item)
                .conditionExpression("attribute_not_exists(donationId)")
                .build());

        return donation;
    }
}
