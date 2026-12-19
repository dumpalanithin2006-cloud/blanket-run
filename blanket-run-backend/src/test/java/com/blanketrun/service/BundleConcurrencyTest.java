package com.blanketrun.service;

import com.blanketrun.dto.BundleClaimRequestDto;
import com.blanketrun.dto.BundleClaimResponseDto;
import com.blanketrun.exception.ConflictException;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.integration.MutableClock;
import com.blanketrun.model.Bundle;
import com.blanketrun.repository.BundleRepository;
import com.blanketrun.repository.FrontendRequestRepository;
import com.blanketrun.repository.IdempotencyRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

/**
 * Verifies 20-thread concurrent claim atomicity and requestToken idempotency in BundleService.
 */
@ExtendWith(MockitoExtension.class)
class BundleConcurrencyTest {
    @Mock
    private BundleRepository bundleRepository;

    @Mock
    private FrontendRequestRepository requestRepository;

    @Mock
    private IdempotencyRepository idempotencyRepository;

    @Mock
    private AuditService auditService;

    @Test
    void twentyConcurrentClaims_exactlyOneWinnerAndNineteenAlreadyClaimed() throws Exception {
        MutableClock clock = new MutableClock(Instant.ofEpochSecond(1_700_000_000L));
        AtomicReference<String> ownerRef = new AtomicReference<>(null);
        Map<String, String> idempStore = new java.util.concurrent.ConcurrentHashMap<>();

        lenient().when(requestRepository.findAll()).thenReturn(List.of());
        lenient().when(idempotencyRepository.findPayload(anyString()))
                .thenAnswer(inv -> Optional.ofNullable(idempStore.get(inv.getArgument(0))));
        lenient().doAnswer(inv -> {
            idempStore.putIfAbsent(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(idempotencyRepository).savePayload(anyString(), anyString(), anyLong());

        when(bundleRepository.claimBundleAtomic(anyString(), anyString(), anyLong(), anyLong()))
                .thenAnswer(inv -> {
                    String vol = inv.getArgument(1);
                    long exp = inv.getArgument(3);
                    if (!ownerRef.compareAndSet(null, vol)) {
                        throw ConditionalCheckFailedException.builder().message("Condition not met").build();
                    }
                    Bundle b = new Bundle();
                    b.setBundleId("BND-RACE-1");
                    b.setItemType("Blankets");
                    b.setQuantity(30);
                    b.setStatus("CLAIMED");
                    b.setVolunteerName(vol);
                    b.setHoldExpiresAt(exp);
                    return b;
                });

        lenient().when(bundleRepository.findById("BND-RACE-1")).thenAnswer(inv -> {
            Bundle b = new Bundle();
            b.setBundleId("BND-RACE-1");
            b.setStatus("CLAIMED");
            b.setVolunteerName(ownerRef.get());
            return Optional.of(b);
        });

        BundleService service = new BundleService(bundleRepository, requestRepository, idempotencyRepository, auditService, clock, 900L);

        int threads = 20;
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        List<Future<String>> futures = new ArrayList<>();

        for (int i = 1; i <= threads; i++) {
            final String volName = "Volunteer-" + i;
            Callable<String> task = () -> {
                ready.countDown();
                start.await();
                try {
                    BundleClaimResponseDto res = service.claimBundle(
                            "BND-RACE-1",
                            new BundleClaimRequestDto(volName, UUID.randomUUID().toString())
                    );
                    return "WON:" + res.getVolunteerName();
                } catch (ConflictException ex) {
                    assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.ALREADY_CLAIMED);
                    return "CONFLICT:" + ex.getClaimedBy();
                }
            };
            futures.add(pool.submit(task));
        }

        ready.await();
        start.countDown();

        List<String> winners = new ArrayList<>();
        List<String> conflicts = new ArrayList<>();
        for (Future<String> f : futures) {
            String out = f.get();
            if (out.startsWith("WON:")) winners.add(out);
            else conflicts.add(out);
        }
        pool.shutdownNow();

        assertThat(winners).hasSize(1);
        assertThat(conflicts).hasSize(19);

        // Idempotency check: same requestToken sent twice returns same success without conflict
        String idemToken = UUID.randomUUID().toString();
        ownerRef.set(null); // reset to simulate clean claim with token
        BundleClaimResponseDto first = service.claimBundle("BND-RACE-1", new BundleClaimRequestDto("Ravi", idemToken));
        BundleClaimResponseDto replay = service.claimBundle("BND-RACE-1", new BundleClaimRequestDto("Ravi", idemToken));
        assertThat(replay.getVolunteerName()).isEqualTo(first.getVolunteerName());
        assertThat(replay.getHoldExpiresAt()).isEqualTo(first.getHoldExpiresAt());
    }
}
