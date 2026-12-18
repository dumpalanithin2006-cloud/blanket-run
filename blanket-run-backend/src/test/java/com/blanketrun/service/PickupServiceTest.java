package com.blanketrun.service;

import com.blanketrun.dto.ClaimRequest;
import com.blanketrun.dto.ClaimResponse;
import com.blanketrun.dto.ConfirmPickupRequest;
import com.blanketrun.dto.ConfirmPickupResponse;
import com.blanketrun.dto.ReleaseRequest;
import com.blanketrun.dto.ReleaseResponse;
import com.blanketrun.exception.ConflictException;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.exception.ForbiddenException;
import com.blanketrun.exception.NotFoundException;
import com.blanketrun.exception.ValidationException;
import com.blanketrun.model.Pickup;
import com.blanketrun.model.PickupStatus;
import com.blanketrun.repository.PickupRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PickupServiceTest {
    private static final long NOW_EPOCH = 1_700_000_000L;
    private static final long TTL_SECONDS = 900L;

    @Mock
    private PickupRepository pickupRepository;

    private PickupService service;

    @BeforeEach
    void setUp() {
        Clock fixedClock = Clock.fixed(Instant.ofEpochSecond(NOW_EPOCH), ZoneOffset.UTC);
        service = new PickupService(pickupRepository, fixedClock, TTL_SECONDS);
    }

    @Test
    void getAvailablePickups_normalizesExpiredClaimToAvailable() {
        Pickup available = new Pickup();
        available.setPickupId("p-1");
        available.setStatus(PickupStatus.AVAILABLE);

        Pickup expired = new Pickup();
        expired.setPickupId("p-2");
        expired.setStatus(PickupStatus.CLAIMED);
        expired.setClaimedBy("Old Volunteer");
        expired.setClaimExpiresAt(NOW_EPOCH - 10);

        when(pickupRepository.findAvailableOrExpiredPickups(NOW_EPOCH))
                .thenReturn(List.of(available, expired));

        List<Pickup> result = service.getAvailablePickups();

        assertThat(result).hasSize(2);
        assertThat(result.get(0).getStatus()).isEqualTo(PickupStatus.AVAILABLE);
        assertThat(result.get(1).getStatus()).isEqualTo(PickupStatus.AVAILABLE);
        assertThat(result.get(1).getClaimedBy()).isNull();
        assertThat(result.get(1).getClaimExpiresAt()).isNull();
    }

    @Test
    void claimPickup_success_setsExpiresAt() {
        Pickup updated = new Pickup();
        updated.setPickupId("p-1");
        updated.setStatus(PickupStatus.CLAIMED);
        updated.setClaimedBy("Alice");
        updated.setClaimExpiresAt(NOW_EPOCH + TTL_SECONDS);

        when(pickupRepository.claimPickup(
                eq("p-1"), eq("Alice"), eq(NOW_EPOCH), eq(NOW_EPOCH + TTL_SECONDS), anyString()))
                .thenReturn(updated);

        ClaimResponse response = service.claimPickup(new ClaimRequest(" p-1 ", " Alice "));

        assertThat(response.getPickupId()).isEqualTo("p-1");
        assertThat(response.getStatus()).isEqualTo(PickupStatus.CLAIMED);
        assertThat(response.getClaimedBy()).isEqualTo("Alice");
        assertThat(response.getClaimExpiresAt()).isEqualTo(NOW_EPOCH + TTL_SECONDS);
    }

    @Test
    void claimPickup_whenMissing_throwsNotFound() {
        when(pickupRepository.claimPickup(anyString(), anyString(), anyLong(), anyLong(), anyString()))
                .thenThrow(ConditionalCheckFailedException.builder().build());
        when(pickupRepository.findById("missing")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.claimPickup(new ClaimRequest("missing", "Alice")))
                .isInstanceOf(NotFoundException.class)
                .satisfies(ex -> assertThat(((NotFoundException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.PICKUP_NOT_FOUND));
    }

    @Test
    void claimPickup_whenAlreadyClaimed_throwsConflictWithoutLeakingClaimant() {
        Pickup existing = new Pickup();
        existing.setPickupId("p-1");
        existing.setStatus(PickupStatus.CLAIMED);
        existing.setClaimedBy("SecretVolunteer");
        existing.setClaimExpiresAt(NOW_EPOCH + 500);

        when(pickupRepository.claimPickup(anyString(), anyString(), anyLong(), anyLong(), anyString()))
                .thenThrow(ConditionalCheckFailedException.builder().build());
        when(pickupRepository.findById("p-1")).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> service.claimPickup(new ClaimRequest("p-1", "Bob")))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> {
                    ConflictException ce = (ConflictException) ex;
                    assertThat(ce.getErrorCode()).isEqualTo(ErrorCode.PICKUP_ALREADY_CLAIMED);
                    assertThat(ce.getMessage()).doesNotContain("SecretVolunteer");
                });
    }

    @Test
    void claimPickup_invalidVolunteerName_throwsValidationException() {
        assertThatThrownBy(() -> service.claimPickup(new ClaimRequest("p-1", "A")))
                .isInstanceOf(ValidationException.class);
    }

    @Test
    void confirmPickup_success() {
        Pickup confirmed = new Pickup();
        confirmed.setPickupId("p-1");
        confirmed.setStatus(PickupStatus.CONFIRMED);
        confirmed.setClaimedBy("Alice");
        confirmed.setConfirmedAt("2023-11-14T22:13:20Z");

        when(pickupRepository.confirmPickup(eq("p-1"), eq("Alice"), eq(NOW_EPOCH), anyString()))
                .thenReturn(confirmed);

        ConfirmPickupResponse response = service.confirmPickup(new ConfirmPickupRequest("p-1", "Alice"));
        assertThat(response.getStatus()).isEqualTo(PickupStatus.CONFIRMED);
        assertThat(response.getClaimedBy()).isEqualTo("Alice");
    }

    @Test
    void confirmPickup_expiredClaim_throwsClaimExpired() {
        Pickup existing = new Pickup();
        existing.setPickupId("p-1");
        existing.setStatus(PickupStatus.CLAIMED);
        existing.setClaimedBy("Alice");
        existing.setClaimExpiresAt(NOW_EPOCH - 1);

        when(pickupRepository.confirmPickup(anyString(), anyString(), anyLong(), anyString()))
                .thenThrow(ConditionalCheckFailedException.builder().build());
        when(pickupRepository.findById("p-1")).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> service.confirmPickup(new ConfirmPickupRequest("p-1", "Alice")))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> assertThat(((ConflictException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.CLAIM_EXPIRED));
    }

    @Test
    void confirmPickup_wrongOwner_throwsNotClaimOwner() {
        Pickup existing = new Pickup();
        existing.setPickupId("p-1");
        existing.setStatus(PickupStatus.CLAIMED);
        existing.setClaimedBy("Alice");
        existing.setClaimExpiresAt(NOW_EPOCH + 300);

        when(pickupRepository.confirmPickup(anyString(), anyString(), anyLong(), anyString()))
                .thenThrow(ConditionalCheckFailedException.builder().build());
        when(pickupRepository.findById("p-1")).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> service.confirmPickup(new ConfirmPickupRequest("p-1", "Bob")))
                .isInstanceOf(ForbiddenException.class)
                .satisfies(ex -> assertThat(((ForbiddenException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.NOT_CLAIM_OWNER));
    }

    @Test
    void releasePickup_success() {
        Pickup released = new Pickup();
        released.setPickupId("p-1");
        released.setStatus(PickupStatus.AVAILABLE);

        when(pickupRepository.releasePickup(eq("p-1"), eq("Alice"), anyString()))
                .thenReturn(released);

        ReleaseResponse response = service.releasePickup(new ReleaseRequest("p-1", "Alice"));
        assertThat(response.getStatus()).isEqualTo(PickupStatus.AVAILABLE);
    }

    @Test
    void releasePickup_confirmedPickup_throwsInvalidState() {
        Pickup existing = new Pickup();
        existing.setPickupId("p-1");
        existing.setStatus(PickupStatus.CONFIRMED);
        existing.setClaimedBy("Alice");

        when(pickupRepository.releasePickup(anyString(), anyString(), anyString()))
                .thenThrow(ConditionalCheckFailedException.builder().build());
        when(pickupRepository.findById("p-1")).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> service.releasePickup(new ReleaseRequest("p-1", "Alice")))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> assertThat(((ConflictException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.INVALID_STATE));
    }
}
