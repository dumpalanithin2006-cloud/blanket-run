package com.blanketrun.integration;

import com.blanketrun.dto.ApprovalRequestDto;
import com.blanketrun.dto.BundleClaimRequestDto;
import com.blanketrun.dto.BundleClaimResponseDto;
import com.blanketrun.dto.CreateDonationDto;
import com.blanketrun.dto.CreateFrontendRequestDto;
import com.blanketrun.dto.FrontendShelterRequestDto;
import com.blanketrun.dto.StatsResponseDto;
import com.blanketrun.dto.UpdateFrontendRequestDto;
import com.blanketrun.exception.ConflictException;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.model.AuditEntry;
import com.blanketrun.model.Bundle;
import com.blanketrun.model.ItemDonation;
import com.blanketrun.repository.AuditRepository;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.repository.FrontendRequestRepository;
import com.blanketrun.repository.IdempotencyRepository;
import com.blanketrun.repository.ItemDonationRepository;
import com.blanketrun.service.AuditService;
import com.blanketrun.service.BundleService;
import com.blanketrun.service.FrontendRequestService;
import com.blanketrun.service.ItemDonationService;
import com.blanketrun.service.StatsService;
import com.blanketrun.util.DynamoClientFactory;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeDefinition;
import software.amazon.awssdk.services.dynamodb.model.BillingMode;
import software.amazon.awssdk.services.dynamodb.model.CreateTableRequest;
import software.amazon.awssdk.services.dynamodb.model.DeleteTableRequest;
import software.amazon.awssdk.services.dynamodb.model.KeySchemaElement;
import software.amazon.awssdk.services.dynamodb.model.KeyType;
import software.amazon.awssdk.services.dynamodb.model.ResourceInUseException;
import software.amazon.awssdk.services.dynamodb.model.ScalarAttributeType;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FrontendApiDynamoDbIT {
    private static final long CLAIM_TTL_SECONDS = 900L;
    private static final String SUFFIX = UUID.randomUUID().toString().substring(0, 8);
    private static final String DONATIONS_TABLE = "it-fe-donations-" + SUFFIX;
    private static final String REQUESTS_TABLE = "it-fe-requests-" + SUFFIX;
    private static final String BUNDLES_TABLE = "it-fe-bundles-" + SUFFIX;
    private static final String AUDIT_TABLE = "it-fe-audit-" + SUFFIX;
    private static final String IDEMPOTENCY_TABLE = "it-fe-idemp-" + SUFFIX;

    private static DynamoDbClient dynamoDb;
    private static ItemDonationRepository donationRepo;
    private static FrontendRequestRepository requestRepo;
    private static BundleRepository bundleRepo;
    private static AuditRepository auditRepo;
    private static IdempotencyRepository idempotencyRepo;

    private MutableClock clock;
    private AuditService auditService;
    private ItemDonationService donationService;
    private FrontendRequestService requestService;
    private BundleService bundleService;
    private StatsService statsService;

    @BeforeAll
    static void initTables() {
        String endpoint = System.getenv("DYNAMODB_ENDPOINT");
        if (endpoint == null || endpoint.isBlank()) {
            endpoint = "http://localhost:8000";
        }
        dynamoDb = DynamoClientFactory.createClientForEndpoint(endpoint, "us-east-1");
        createTableIfAbsent(DONATIONS_TABLE, "donationId");
        createTableIfAbsent(REQUESTS_TABLE, "id");
        createTableIfAbsent(BUNDLES_TABLE, "bundleId");
        createTableIfAbsent(AUDIT_TABLE, "id");
        createTableIfAbsent(IDEMPOTENCY_TABLE, "token");

        donationRepo = new ItemDonationRepository(dynamoDb, DONATIONS_TABLE);
        requestRepo = new FrontendRequestRepository(dynamoDb, REQUESTS_TABLE);
        bundleRepo = new BundleRepository(dynamoDb, BUNDLES_TABLE);
        auditRepo = new AuditRepository(dynamoDb, AUDIT_TABLE);
        idempotencyRepo = new IdempotencyRepository(dynamoDb, IDEMPOTENCY_TABLE);
    }

    @AfterAll
    static void cleanupTables() {
        if (dynamoDb != null) {
            deleteQuietly(DONATIONS_TABLE);
            deleteQuietly(REQUESTS_TABLE);
            deleteQuietly(BUNDLES_TABLE);
            deleteQuietly(AUDIT_TABLE);
            deleteQuietly(IDEMPOTENCY_TABLE);
            dynamoDb.close();
        }
    }

    @BeforeEach
    void setUp() {
        clock = new MutableClock(Instant.ofEpochSecond(1_700_000_000L));
        auditService = new AuditService(auditRepo, clock);
        donationService = new ItemDonationService(donationRepo, bundleRepo, requestRepo, auditService, clock);
        requestService = new FrontendRequestService(requestRepo, bundleRepo, auditService, clock);
        bundleService = new BundleService(bundleRepo, requestRepo, idempotencyRepo, auditService, clock, CLAIM_TTL_SECONDS);
        statsService = new StatsService(donationRepo, requestRepo, bundleRepo, bundleService, clock);
    }

    @Test
    void fullWorkflow_createRequestApproveDonateClaimEditAckPickupDeliverStatsAudit() {
        // 1. Create request
        CreateFrontendRequestDto reqDto = new CreateFrontendRequestDto();
        reqDto.setShelterName("Anbu Shelter");
        reqDto.setLocation("Ukkadam, Coimbatore");
        reqDto.setItemType("Blankets");
        reqDto.setQuantity(30);
        reqDto.setUrgency("URGENT");

        FrontendShelterRequestDto req = requestService.createRequest(reqDto);
        assertThat(req.getApprovalStatus()).isEqualTo("PENDING");
        assertThat(req.getStatus()).isEqualTo("OPEN");

        // 2. Approve request
        ApprovalRequestDto approveDto = new ApprovalRequestDto();
        approveDto.setApprove(true);
        FrontendShelterRequestDto approved = requestService.approveRequest(req.getRequestId(), approveDto);
        assertThat(approved.getApprovalStatus()).isEqualTo("APPROVED");

        // 3. Create donation (creates matching bundle)
        CreateDonationDto donDto = new CreateDonationDto();
        donDto.setDonorName("Rahul");
        donDto.setLocation("RS Puram, Coimbatore");
        donDto.setItemType("Blankets");
        donDto.setQuantity(15);

        ItemDonation donation = donationService.createDonation(donDto);
        assertThat(donation.getDonationId()).startsWith("DON-");
        assertThat(donation.getCollectionPoint()).isEqualTo("RS Puram Community Hall");

        List<Bundle> bundles = bundleService.listBundles();
        Bundle target = bundles.stream()
                .filter(b -> "AVAILABLE".equals(b.getStatus()) && req.getRequestId().equals(b.getRequestId()))
                .findFirst()
                .orElseThrow();

        // 4. Claim bundle with idempotency token
        String token = "idemp-tok-" + UUID.randomUUID();
        BundleClaimResponseDto firstClaim = bundleService.claimBundle(target.getBundleId(), new BundleClaimRequestDto("Ravi", token));
        assertThat(firstClaim.getStatus()).isEqualTo("CLAIMED");
        assertThat(firstClaim.getVolunteerName()).isEqualTo("Ravi");
        assertThat(firstClaim.getHoldExpiresAt()).isEqualTo(1_700_000_000_000L + CLAIM_TTL_SECONDS * 1000L);

        // Replaying same token returns same response idempotently
        BundleClaimResponseDto replay = bundleService.claimBundle(target.getBundleId(), new BundleClaimRequestDto("Ravi", token));
        assertThat(replay.getBundleId()).isEqualTo(firstClaim.getBundleId());
        assertThat(replay.getVolunteerName()).isEqualTo("Ravi");

        // Different volunteer gets ALREADY_CLAIMED conflict with claimedBy
        assertThatThrownBy(() -> bundleService.claimBundle(target.getBundleId(), new BundleClaimRequestDto("Arjun", "other-tok")))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> {
                    ConflictException ce = (ConflictException) ex;
                    assertThat(ce.getErrorCode()).isEqualTo(ErrorCode.ALREADY_CLAIMED);
                    assertThat(ce.getClaimedBy()).isEqualTo("Ravi");
                });

        // 5. Shelter edits quantity mid-route -> flags active bundle needsReview
        UpdateFrontendRequestDto editDto = new UpdateFrontendRequestDto();
        editDto.setQuantity(25);
        editDto.setUrgency("URGENT");
        FrontendShelterRequestDto edited = requestService.updateRequest(req.getRequestId(), editDto);
        assertThat(edited.getPreviousQuantity()).isEqualTo(30);
        assertThat(edited.getQuantity()).isEqualTo(25);
        assertThat(edited.getNeedsReview()).isTrue();

        Bundle flagged = bundleRepo.findById(target.getBundleId()).orElseThrow();
        assertThat(flagged.getNeedsReview()).isTrue();
        assertThat(flagged.getPreviousQuantity()).isEqualTo(30);
        assertThat(flagged.getNewQuantity()).isEqualTo(25);

        // 6. Acknowledge review clears needsReview
        Bundle acked = bundleService.acknowledgeReview(target.getBundleId());
        assertThat(acked.getNeedsReview()).isFalse();

        // 7. Pickup & deliver -> updates request fulfilledQuantity and status
        Bundle pickedUp = bundleService.confirmPickup(target.getBundleId());
        assertThat(pickedUp.getStatus()).isEqualTo("PICKED_UP");

        Bundle delivered = bundleService.deliverBundle(target.getBundleId());
        assertThat(delivered.getStatus()).isEqualTo("DELIVERED");

        FrontendShelterRequestDto afterDelivery = requestRepo.findById(req.getRequestId()).orElseThrow();
        assertThat(afterDelivery.getFulfilledQuantity()).isEqualTo(15);
        assertThat(afterDelivery.getStatus()).isEqualTo("PARTIALLY_FULFILLED");

        // 8. Stats & audit
        StatsResponseDto stats = statsService.getStats();
        assertThat(stats.getBlanketsDonated()).isGreaterThanOrEqualTo(15);
        assertThat(stats.getDeliveriesDone()).isGreaterThanOrEqualTo(1);
        assertThat(stats.getCollectionPoints()).hasSize(5);

        List<AuditEntry> audit = auditService.getAuditLog();
        assertThat(audit).extracting(AuditEntry::getType)
                .contains("REQUEST", "APPROVAL", "DONATION", "CLAIM", "REQUEST_EDIT", "ACKNOWLEDGE", "PICKUP", "DELIVERY");
    }

    @Test
    void expiredHold_releasesAutomaticallyAndCanBeReclaimed() {
        CreateDonationDto donDto = new CreateDonationDto();
        donDto.setDonorName("Priya");
        donDto.setLocation("Peelamedu, Coimbatore");
        donDto.setItemType("Jackets");
        donDto.setQuantity(10);
        donationService.createDonation(donDto);

        Bundle b = bundleService.listBundles().stream()
                .filter(x -> "Jackets".equals(x.getItemType()) && "AVAILABLE".equals(x.getStatus()))
                .findFirst()
                .orElseThrow();

        bundleService.claimBundle(b.getBundleId(), new BundleClaimRequestDto("Divya", "tok-exp-1"));
        clock.advanceSeconds(CLAIM_TTL_SECONDS + 2);

        List<Bundle> afterExpiry = bundleService.listBundles();
        Bundle released = afterExpiry.stream()
                .filter(x -> x.getBundleId().equals(b.getBundleId()))
                .findFirst()
                .orElseThrow();
        assertThat(released.getStatus()).isEqualTo("AVAILABLE");
        assertThat(released.getVolunteerName()).isNull();

        BundleClaimResponseDto reclaimed = bundleService.claimBundle(b.getBundleId(), new BundleClaimRequestDto("Karthik", "tok-exp-2"));
        assertThat(reclaimed.getVolunteerName()).isEqualTo("Karthik");
    }

    @Test
    void twentyConcurrentBundleClaims_exactlyOneWinnerAndNineteenConflicts() throws Exception {
        CreateDonationDto donDto = new CreateDonationDto();
        donDto.setDonorName("RaceDonor");
        donDto.setLocation("Gandhipuram, Coimbatore");
        donDto.setItemType("Blankets");
        donDto.setQuantity(12);
        donationService.createDonation(donDto);

        Bundle b = bundleService.listBundles().stream()
                .filter(x -> "AVAILABLE".equals(x.getStatus()))
                .findFirst()
                .orElseThrow();

        int count = 20;
        ExecutorService pool = Executors.newFixedThreadPool(count);
        CountDownLatch ready = new CountDownLatch(count);
        CountDownLatch go = new CountDownLatch(1);
        List<Callable<String>> tasks = new ArrayList<>();
        for (int i = 1; i <= count; i++) {
            final String name = "Vol-" + i;
            tasks.add(() -> {
                ready.countDown();
                go.await(10, TimeUnit.SECONDS);
                try {
                    bundleService.claimBundle(b.getBundleId(), new BundleClaimRequestDto(name, "race-" + UUID.randomUUID()));
                    return "WIN:" + name;
                } catch (ConflictException ex) {
                    return "CONFLICT:" + ex.getErrorCode();
                }
            });
        }
        List<Future<String>> futures = new ArrayList<>();
        for (Callable<String> t : tasks) {
            futures.add(pool.submit(t));
        }
        assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
        go.countDown();

        int winners = 0;
        int conflicts = 0;
        for (Future<String> f : futures) {
            String res = f.get(15, TimeUnit.SECONDS);
            if (res.startsWith("WIN:")) winners++;
            if (res.equals("CONFLICT:ALREADY_CLAIMED")) conflicts++;
        }
        pool.shutdown();
        pool.awaitTermination(10, TimeUnit.SECONDS);

        assertThat(winners).isEqualTo(1);
        assertThat(conflicts).isEqualTo(19);
    }

    private static void createTableIfAbsent(String tableName, String pk) {
        try {
            dynamoDb.createTable(CreateTableRequest.builder()
                    .tableName(tableName)
                    .billingMode(BillingMode.PAY_PER_REQUEST)
                    .attributeDefinitions(AttributeDefinition.builder()
                            .attributeName(pk)
                            .attributeType(ScalarAttributeType.S)
                            .build())
                    .keySchema(KeySchemaElement.builder()
                            .attributeName(pk)
                            .keyType(KeyType.HASH)
                            .build())
                    .build());
        } catch (ResourceInUseException ignored) {
        }
    }

    private static void deleteQuietly(String tableName) {
        try {
            dynamoDb.deleteTable(DeleteTableRequest.builder().tableName(tableName).build());
        } catch (Exception ignored) {
        }
    }
}
