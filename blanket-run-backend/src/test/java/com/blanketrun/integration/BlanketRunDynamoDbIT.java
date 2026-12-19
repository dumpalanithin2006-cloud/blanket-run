package com.blanketrun.integration;

import com.blanketrun.dto.ClaimRequest;
import com.blanketrun.dto.ClaimResponse;
import com.blanketrun.dto.ConfirmPickupRequest;
import com.blanketrun.dto.ConfirmPickupResponse;
import com.blanketrun.dto.CreateShelterRequestDto;
import com.blanketrun.dto.DonateRequest;
import com.blanketrun.dto.DonateResponse;
import com.blanketrun.dto.ReleaseRequest;
import com.blanketrun.dto.ReleaseResponse;
import com.blanketrun.dto.UpdateShelterRequestDto;
import com.blanketrun.exception.ConflictException;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.exception.ForbiddenException;
import com.blanketrun.exception.NotFoundException;
import com.blanketrun.exception.ValidationException;
import com.blanketrun.model.Pickup;
import com.blanketrun.model.PickupStatus;
import com.blanketrun.model.ShelterRequest;
import com.blanketrun.model.ShelterRequestStatus;
import com.blanketrun.model.ShelterUrgency;
import com.blanketrun.repository.DonationRepository;
import com.blanketrun.repository.PickupRepository;
import com.blanketrun.repository.ShelterRequestRepository;
import com.blanketrun.service.DonationService;
import com.blanketrun.service.PickupService;
import com.blanketrun.service.ShelterRequestService;
import com.blanketrun.util.DynamoClientFactory;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeDefinition;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.BillingMode;
import software.amazon.awssdk.services.dynamodb.model.CreateTableRequest;
import software.amazon.awssdk.services.dynamodb.model.DeleteTableRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.KeySchemaElement;
import software.amazon.awssdk.services.dynamodb.model.KeyType;
import software.amazon.awssdk.services.dynamodb.model.ResourceInUseException;
import software.amazon.awssdk.services.dynamodb.model.ScalarAttributeType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BlanketRunDynamoDbIT {
    private static final long CLAIM_TTL_SECONDS = 900L;
    private static final String RUN_SUFFIX = UUID.randomUUID().toString().substring(0, 8);
    private static final String PICKUPS_TABLE = "it-pickups-" + RUN_SUFFIX;
    private static final String SHELTER_TABLE = "it-shelters-" + RUN_SUFFIX;
    private static final String DONATIONS_TABLE = "it-donations-" + RUN_SUFFIX;

    private static DynamoDbClient dynamoDb;
    private static PickupRepository pickupRepository;
    private static ShelterRequestRepository shelterRepository;
    private static DonationRepository donationRepository;

    private MutableClock clock;
    private PickupService pickupService;
    private ShelterRequestService shelterService;
    private DonationService donationService;

    @BeforeAll
    static void initTables() {
        String endpoint = System.getenv("DYNAMODB_ENDPOINT");
        if (endpoint == null || endpoint.isBlank()) {
            endpoint = "http://localhost:8000";
        }
        dynamoDb = DynamoClientFactory.createClientForEndpoint(endpoint, "us-east-1");

        createTableIfAbsent(PICKUPS_TABLE, "pickupId");
        createTableIfAbsent(SHELTER_TABLE, "id");
        createTableIfAbsent(DONATIONS_TABLE, "donationId");

        pickupRepository = new PickupRepository(dynamoDb, PICKUPS_TABLE);
        shelterRepository = new ShelterRequestRepository(dynamoDb, SHELTER_TABLE);
        donationRepository = new DonationRepository(dynamoDb, DONATIONS_TABLE);
    }

    @AfterAll
    static void cleanupTables() {
        if (dynamoDb != null) {
            deleteTableQuietly(PICKUPS_TABLE);
            deleteTableQuietly(SHELTER_TABLE);
            deleteTableQuietly(DONATIONS_TABLE);
            dynamoDb.close();
        }
    }

    @BeforeEach
    void setUpServices() {
        clock = new MutableClock(Instant.ofEpochSecond(1_700_000_000L));
        pickupService = new PickupService(pickupRepository, clock, CLAIM_TTL_SECONDS);
        shelterService = new ShelterRequestService(shelterRepository, clock);
        donationService = new DonationService(donationRepository, clock);
    }

    @Test
    void claimSuccessAndDoubleClaimConflict() {
        String pickupId = seedAvailablePickup("Downtown Blankets");

        ClaimResponse first = pickupService.claimPickup(new ClaimRequest(pickupId, "Alice"));
        assertThat(first.getStatus()).isEqualTo(PickupStatus.CLAIMED);
        assertThat(first.getClaimedBy()).isEqualTo("Alice");
        assertThat(first.getClaimExpiresAt()).isEqualTo(1_700_000_000L + CLAIM_TTL_SECONDS);

        assertThatThrownBy(() -> pickupService.claimPickup(new ClaimRequest(pickupId, "Bob")))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> {
                    ConflictException ce = (ConflictException) ex;
                    assertThat(ce.getErrorCode()).isEqualTo(ErrorCode.PICKUP_ALREADY_CLAIMED);
                    assertThat(ce.getMessage()).doesNotContain("Alice");
                });
    }

    @Test
    void expiredClaim_showsAsAvailableAndCanBeReclaimed() {
        String pickupId = seedAvailablePickup("Northside Coats");

        pickupService.claimPickup(new ClaimRequest(pickupId, "Alice"));
        assertThat(pickupService.getAvailablePickups())
                .noneMatch(p -> p.getPickupId().equals(pickupId));

        clock.advanceSeconds(CLAIM_TTL_SECONDS + 1);

        List<Pickup> available = pickupService.getAvailablePickups();
        assertThat(available)
                .filteredOn(p -> p.getPickupId().equals(pickupId))
                .singleElement()
                .satisfies(p -> {
                    assertThat(p.getStatus()).isEqualTo(PickupStatus.AVAILABLE);
                    assertThat(p.getClaimedBy()).isNull();
                    assertThat(p.getClaimExpiresAt()).isNull();
                });

        ClaimResponse reclaimed = pickupService.claimPickup(new ClaimRequest(pickupId, "Bob"));
        assertThat(reclaimed.getStatus()).isEqualTo(PickupStatus.CLAIMED);
        assertThat(reclaimed.getClaimedBy()).isEqualTo("Bob");
    }

    @Test
    void confirmPickup_success_andWrongOwnerAndExpired() {
        String pickupId = seedAvailablePickup("Eastside Socks");

        pickupService.claimPickup(new ClaimRequest(pickupId, "Alice"));

        assertThatThrownBy(() -> pickupService.confirmPickup(new ConfirmPickupRequest(pickupId, "Bob")))
                .isInstanceOf(ForbiddenException.class)
                .satisfies(ex -> assertThat(((ForbiddenException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.NOT_CLAIM_OWNER));

        ConfirmPickupResponse confirmed = pickupService.confirmPickup(new ConfirmPickupRequest(pickupId, "Alice"));
        assertThat(confirmed.getStatus()).isEqualTo(PickupStatus.CONFIRMED);
        assertThat(confirmed.getClaimedBy()).isEqualTo("Alice");
        assertThat(confirmed.getConfirmedAt()).isNotBlank();

        Pickup stored = pickupRepository.findById(pickupId).orElseThrow();
        assertThat(stored.getStatus()).isEqualTo(PickupStatus.CONFIRMED);
        assertThat(stored.getClaimExpiresAt()).isNull();

        String expiredPickupId = seedAvailablePickup("Westside Scarves");
        pickupService.claimPickup(new ClaimRequest(expiredPickupId, "Alice"));
        clock.advanceSeconds(CLAIM_TTL_SECONDS + 5);

        assertThatThrownBy(() -> pickupService.confirmPickup(new ConfirmPickupRequest(expiredPickupId, "Alice")))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> assertThat(((ConflictException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.CLAIM_EXPIRED));
    }

    @Test
    void releasePickup_successAndInvalidStateOnConfirmedAndWrongOwner() {
        String pickupId = seedAvailablePickup("Southside Gloves");

        pickupService.claimPickup(new ClaimRequest(pickupId, "Alice"));

        assertThatThrownBy(() -> pickupService.releasePickup(new ReleaseRequest(pickupId, "Bob")))
                .isInstanceOf(ForbiddenException.class)
                .satisfies(ex -> assertThat(((ForbiddenException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.NOT_CLAIM_OWNER));

        ReleaseResponse released = pickupService.releasePickup(new ReleaseRequest(pickupId, "Alice"));
        assertThat(released.getStatus()).isEqualTo(PickupStatus.AVAILABLE);

        Pickup storedAfterRelease = pickupRepository.findById(pickupId).orElseThrow();
        assertThat(storedAfterRelease.getStatus()).isEqualTo(PickupStatus.AVAILABLE);
        assertThat(storedAfterRelease.getClaimedBy()).isNull();
        assertThat(storedAfterRelease.getClaimExpiresAt()).isNull();

        pickupService.claimPickup(new ClaimRequest(pickupId, "Carol"));
        pickupService.confirmPickup(new ConfirmPickupRequest(pickupId, "Carol"));

        assertThatThrownBy(() -> pickupService.releasePickup(new ReleaseRequest(pickupId, "Carol")))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> assertThat(((ConflictException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.INVALID_STATE));
    }

    @Test
    void shelterRequestCrud() {
        CreateShelterRequestDto createDto = new CreateShelterRequestDto();
        createDto.setShelterName("Harbor Lights Shelter");
        createDto.setItemNeeded("Thermal Blankets");
        createDto.setQuantity(40);
        createDto.setUrgency("HIGH");
        createDto.setNotes("Need before weekend freeze");

        ShelterRequest created = shelterService.createShelterRequest(createDto);
        assertThat(created.getStatus()).isEqualTo(ShelterRequestStatus.OPEN);
        assertThat(created.getUrgency()).isEqualTo(ShelterUrgency.HIGH);

        assertThat(shelterService.listShelterRequests("OPEN"))
                .anyMatch(r -> r.getId().equals(created.getId()));

        UpdateShelterRequestDto updateDto = new UpdateShelterRequestDto();
        updateDto.setStatus("FULFILLED");
        updateDto.setQuantity(45);
        updateDto.setNotes("Delivered by team B");

        ShelterRequest updated = shelterService.updateShelterRequest(created.getId(), updateDto);
        assertThat(updated.getStatus()).isEqualTo(ShelterRequestStatus.FULFILLED);
        assertThat(updated.getQuantity()).isEqualTo(45);
        assertThat(updated.getNotes()).isEqualTo("Delivered by team B");

        assertThat(shelterService.listShelterRequests("OPEN"))
                .noneMatch(r -> r.getId().equals(created.getId()));
        assertThat(shelterService.listShelterRequests("FULFILLED"))
                .anyMatch(r -> r.getId().equals(created.getId()));

        assertThatThrownBy(() -> shelterService.updateShelterRequest("non-existent-id", updateDto))
                .isInstanceOf(NotFoundException.class)
                .satisfies(ex -> assertThat(((NotFoundException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.SHELTER_REQUEST_NOT_FOUND));
    }

    @Test
    void donateValidationAndPersistence() {
        DonateRequest valid = new DonateRequest();
        valid.setAmount(new BigDecimal("75.50"));
        valid.setDonorName("Taylor");
        valid.setMessage("For winter coats");

        DonateResponse response = donationService.recordDonation(valid);
        assertThat(response.getDonationId()).isNotBlank();
        assertThat(response.getCurrency()).isEqualTo("USD");
        assertThat(response.getMessage()).isEqualTo(DonationService.MOCK_CONFIRMATION_MESSAGE);

        var item = dynamoDb.getItem(GetItemRequest.builder()
                .tableName(DONATIONS_TABLE)
                .key(Map.of("donationId", AttributeValue.fromS(response.getDonationId())))
                .build()).item();
        assertThat(item).isNotEmpty();
        assertThat(new BigDecimal(item.get("amount").n())).isEqualByComparingTo("75.50");

        DonateRequest invalid = new DonateRequest();
        invalid.setAmount(new BigDecimal("10.123"));
        assertThatThrownBy(() -> donationService.recordDonation(invalid))
                .isInstanceOf(ValidationException.class);
    }

    @Test
    void twentyConcurrentClaims_exactlyOneSucceedsAndNineteenConflict() throws Exception {
        String pickupId = seedAvailablePickup("High-Contention Winter Bundle");
        int threadCount = 20;

        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch readyLatch = new CountDownLatch(threadCount);
        CountDownLatch startGate = new CountDownLatch(1);

        List<Callable<ClaimAttemptResult>> tasks = new ArrayList<>();
        for (int i = 1; i <= threadCount; i++) {
            final String volunteer = String.format("Volunteer-%02d", i);
            tasks.add(() -> {
                readyLatch.countDown();
                startGate.await(10, TimeUnit.SECONDS);
                try {
                    ClaimResponse resp = pickupService.claimPickup(new ClaimRequest(pickupId, volunteer));
                    return ClaimAttemptResult.success(resp.getClaimedBy());
                } catch (ConflictException ex) {
                    return ClaimAttemptResult.conflict(ex.getErrorCode());
                } catch (Exception ex) {
                    return ClaimAttemptResult.otherError(ex.getClass().getSimpleName() + ": " + ex.getMessage());
                }
            });
        }

        List<Future<ClaimAttemptResult>> futures = new ArrayList<>();
        for (Callable<ClaimAttemptResult> task : tasks) {
            futures.add(executor.submit(task));
        }

        assertThat(readyLatch.await(10, TimeUnit.SECONDS)).isTrue();
        startGate.countDown();

        List<String> winners = new ArrayList<>();
        List<String> conflictCodes = new ArrayList<>();
        List<String> otherErrors = new ArrayList<>();

        for (Future<ClaimAttemptResult> future : futures) {
            ClaimAttemptResult res = future.get(15, TimeUnit.SECONDS);
            if (res.winner != null) {
                winners.add(res.winner);
            } else if (res.conflictCode != null) {
                conflictCodes.add(res.conflictCode);
            } else {
                otherErrors.add(res.otherError);
            }
        }

        executor.shutdown();
        executor.awaitTermination(10, TimeUnit.SECONDS);

        assertThat(otherErrors).isEmpty();
        assertThat(winners).hasSize(1);
        assertThat(conflictCodes).hasSize(19)
                .allMatch(code -> ErrorCode.PICKUP_ALREADY_CLAIMED.equals(code));

        Pickup stored = pickupRepository.findById(pickupId).orElseThrow();
        assertThat(stored.getStatus()).isEqualTo(PickupStatus.CLAIMED);
        assertThat(stored.getClaimedBy()).isEqualTo(winners.get(0));
    }

    private String seedAvailablePickup(String title) {
        String pickupId = "pickup-" + UUID.randomUUID();
        Pickup pickup = new Pickup();
        pickup.setPickupId(pickupId);
        pickup.setTitle(title);
        pickup.setDescription("Assorted warm winter gear");
        pickup.setLocation("123 Main St");
        pickup.setItems(List.of("Wool Blankets", "Winter Coats"));
        pickup.setQuantity(12);
        pickup.setStatus(PickupStatus.AVAILABLE);
        pickup.setCreatedAt("2026-12-18T12:00:00Z");
        pickup.setUpdatedAt("2026-12-18T12:00:00Z");
        pickupRepository.save(pickup);
        return pickupId;
    }

    private static void createTableIfAbsent(String tableName, String pkName) {
        try {
            dynamoDb.createTable(CreateTableRequest.builder()
                    .tableName(tableName)
                    .billingMode(BillingMode.PAY_PER_REQUEST)
                    .attributeDefinitions(AttributeDefinition.builder()
                            .attributeName(pkName)
                            .attributeType(ScalarAttributeType.S)
                            .build())
                    .keySchema(KeySchemaElement.builder()
                            .attributeName(pkName)
                            .keyType(KeyType.HASH)
                            .build())
                    .build());
        } catch (ResourceInUseException ignored) {
            // Table already exists
        }
    }

    private static void deleteTableQuietly(String tableName) {
        try {
            dynamoDb.deleteTable(DeleteTableRequest.builder().tableName(tableName).build());
        } catch (Exception ignored) {
            // Ignore cleanup errors
        }
    }

    private record ClaimAttemptResult(String winner, String conflictCode, String otherError) {
        static ClaimAttemptResult success(String winner) {
            return new ClaimAttemptResult(winner, null, null);
        }

        static ClaimAttemptResult conflict(String conflictCode) {
            return new ClaimAttemptResult(null, conflictCode, null);
        }

        static ClaimAttemptResult otherError(String message) {
            return new ClaimAttemptResult(null, null, message);
        }
    }
}
