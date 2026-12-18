package com.blanketrun.util;

import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.DynamoDbClientBuilder;

import java.net.URI;

public final class DynamoClientFactory {
    private static final DynamoDbClient INSTANCE = buildClient();

    private DynamoClientFactory() {
    }

    public static DynamoDbClient getClient() {
        return INSTANCE;
    }

    public static DynamoDbClient createClientForEndpoint(String endpoint, String region) {
        DynamoDbClientBuilder builder = DynamoDbClient.builder()
                .httpClientBuilder(UrlConnectionHttpClient.builder())
                .region(Region.of(region != null && !region.isBlank() ? region : AppConfig.DEFAULT_REGION));

        if (endpoint != null && !endpoint.isBlank()) {
            builder.endpointOverride(URI.create(endpoint.trim()))
                    .credentialsProvider(StaticCredentialsProvider.create(
                            AwsBasicCredentials.create("local", "local")));
        }

        return builder.build();
    }

    private static DynamoDbClient buildClient() {
        return createClientForEndpoint(AppConfig.getDynamoDbEndpoint(), AppConfig.getAwsRegion());
    }
}
