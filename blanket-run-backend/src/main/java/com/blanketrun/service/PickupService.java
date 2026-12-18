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
import com.blanketrun.model.Pickup;
import com.blanketrun.model.PickupStatus;
import com.blanketrun.repository.PickupRepository;
import com.blanketrun.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;

import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.List;

public class PickupService {
    private final PickupRepository pickupRepository;
    private final Clock clock;
    private final long claimTtlSeconds;

    public PickupService(PickupRepository pickupRepository, Clock clock, long claimTtlSeconds) {
        this.pickupRepository = pickupRepository;
        this.clock = clock;
        this.claimTtlSeconds = claimTtlSeconds;
    }

    public List<Pickup> getAvailablePickups() {
        long nowEpoch = clock.instant().getEpochSecond();
        List<Pickup> pickups = pickupRepository.findAvailableOrExpiredPickups(nowEpoch);
        for (Pickup pickup : pickups) {
            if (pickup.getStatus() == PickupStatus.CLAIMED
                    && pickup.getClaimExpiresAt() != null
                    && pickup.getClaimExpiresAt() < nowEpoch) {
                pickup.setStatus(PickupStatus.AVAILABLE);
                pickup.setClaimedBy(null);
                pickup.setClaimExpiresAt(null);
            }
        }
        return pickups;
    }

    public ClaimResponse claimPickup(ClaimRequest request) {
        String pickupId = Validator.requireNonBlank(
                request.getPickupId(), "pickupId", 1, Validator.MAX_PICKUP_ID_LENGTH);
        String volunteerName = Validator.requireNonBlank(
                request.getVolunteerName(),
                "volunteerName",
                Validator.MIN_VOLUNTEER_NAME_LENGTH,
                Validator.MAX_VOLUNTEER_NAME_LENGTH);

        Instant now = clock.instant();
        long nowEpoch = now.getEpochSecond();
        long expiresAt = nowEpoch + claimTtlSeconds;
        String nowIso = DateTimeFormatter.ISO_INSTANT.format(now);

        try {
            Pickup updated = pickupRepository.claimPickup(pickupId, volunteerName, nowEpoch, expiresAt, nowIso);
            return new ClaimResponse(
                    updated.getPickupId(),
                    updated.getStatus(),
                    updated.getClaimedBy(),
                    updated.getClaimExpiresAt()
            );
        } catch (ConditionalCheckFailedException ex) {
            pickupRepository.findById(pickupId).orElseThrow(() ->
                    new NotFoundException(ErrorCode.PICKUP_NOT_FOUND, "Pickup not found."));
            throw new ConflictException(
                    ErrorCode.PICKUP_ALREADY_CLAIMED,
                    "This pickup has already been claimed by another volunteer.");
        }
    }

    public ConfirmPickupResponse confirmPickup(ConfirmPickupRequest request) {
        String pickupId = Validator.requireNonBlank(
                request.getPickupId(), "pickupId", 1, Validator.MAX_PICKUP_ID_LENGTH);
        String volunteerName = Validator.requireNonBlank(
                request.getVolunteerName(),
                "volunteerName",
                Validator.MIN_VOLUNTEER_NAME_LENGTH,
                Validator.MAX_VOLUNTEER_NAME_LENGTH);

        Instant now = clock.instant();
        long nowEpoch = now.getEpochSecond();
        String nowIso = DateTimeFormatter.ISO_INSTANT.format(now);

        try {
            Pickup updated = pickupRepository.confirmPickup(pickupId, volunteerName, nowEpoch, nowIso);
            return new ConfirmPickupResponse(
                    updated.getPickupId(),
                    updated.getStatus(),
                    updated.getClaimedBy(),
                    updated.getConfirmedAt()
            );
        } catch (ConditionalCheckFailedException ex) {
            Pickup existing = pickupRepository.findById(pickupId).orElseThrow(() ->
                    new NotFoundException(ErrorCode.PICKUP_NOT_FOUND, "Pickup not found."));

            if (existing.getStatus() != PickupStatus.CLAIMED) {
                throw new ConflictException(
                        ErrorCode.INVALID_STATE,
                        "Pickup cannot be confirmed in its current state: " + existing.getStatus() + ".");
            }
            if (!volunteerName.equals(existing.getClaimedBy())) {
                throw new ForbiddenException(
                        ErrorCode.NOT_CLAIM_OWNER,
                        "Only the volunteer who claimed this pickup can confirm it.");
            }
            if (existing.getClaimExpiresAt() == null || existing.getClaimExpiresAt() <= nowEpoch) {
                throw new ConflictException(
                        ErrorCode.CLAIM_EXPIRED,
                        "Your claim has expired. Please claim the pickup again.");
            }
            throw new ConflictException(
                    ErrorCode.INVALID_STATE,
                    "Pickup state changed concurrently; please retry.");
        }
    }

    public ReleaseResponse releasePickup(ReleaseRequest request) {
        String pickupId = Validator.requireNonBlank(
                request.getPickupId(), "pickupId", 1, Validator.MAX_PICKUP_ID_LENGTH);
        String volunteerName = Validator.requireNonBlank(
                request.getVolunteerName(),
                "volunteerName",
                Validator.MIN_VOLUNTEER_NAME_LENGTH,
                Validator.MAX_VOLUNTEER_NAME_LENGTH);

        String nowIso = DateTimeFormatter.ISO_INSTANT.format(clock.instant());

        try {
            Pickup updated = pickupRepository.releasePickup(pickupId, volunteerName, nowIso);
            return new ReleaseResponse(updated.getPickupId(), updated.getStatus());
        } catch (ConditionalCheckFailedException ex) {
            Pickup existing = pickupRepository.findById(pickupId).orElseThrow(() ->
                    new NotFoundException(ErrorCode.PICKUP_NOT_FOUND, "Pickup not found."));

            if (existing.getStatus() != PickupStatus.CLAIMED) {
                throw new ConflictException(
                        ErrorCode.INVALID_STATE,
                        "Pickup cannot be released in its current state: " + existing.getStatus() + ".");
            }
            if (!volunteerName.equals(existing.getClaimedBy())) {
                throw new ForbiddenException(
                        ErrorCode.NOT_CLAIM_OWNER,
                        "Only the volunteer who claimed this pickup can release it.");
            }
            throw new ConflictException(
                    ErrorCode.INVALID_STATE,
                    "Pickup state changed concurrently; please retry.");
        }
    }
}
