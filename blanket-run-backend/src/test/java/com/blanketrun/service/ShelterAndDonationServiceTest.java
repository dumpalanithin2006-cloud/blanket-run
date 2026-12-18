package com.blanketrun.service;

import com.blanketrun.dto.CreateShelterRequestDto;
import com.blanketrun.dto.DonateRequest;
import com.blanketrun.dto.DonateResponse;
import com.blanketrun.dto.UpdateShelterRequestDto;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.exception.NotFoundException;
import com.blanketrun.exception.ValidationException;
import com.blanketrun.model.Donation;
import com.blanketrun.model.ShelterRequest;
import com.blanketrun.model.ShelterRequestStatus;
import com.blanketrun.model.ShelterUrgency;
import com.blanketrun.repository.DonationRepository;
import com.blanketrun.repository.ShelterRequestRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ShelterAndDonationServiceTest {
    private static final Clock FIXED_CLOCK = Clock.fixed(Instant.parse("2026-12-18T15:00:00Z"), ZoneOffset.UTC);

    @Mock
    private ShelterRequestRepository shelterRepository;

    @Mock
    private DonationRepository donationRepository;

    private ShelterRequestService shelterService;
    private DonationService donationService;

    @BeforeEach
    void setUp() {
        shelterService = new ShelterRequestService(shelterRepository, FIXED_CLOCK);
        donationService = new DonationService(donationRepository, FIXED_CLOCK);
    }

    @Test
    void createShelterRequest_defaultsUrgencyToMediumAndStatusToOpen() {
        CreateShelterRequestDto dto = new CreateShelterRequestDto();
        dto.setShelterName("  Hope Haven  ");
        dto.setItemNeeded("  Wool Blankets ");
        dto.setQuantity(30);

        when(shelterRepository.create(any(ShelterRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        ShelterRequest created = shelterService.createShelterRequest(dto);

        assertThat(created.getId()).isNotBlank();
        assertThat(created.getShelterName()).isEqualTo("Hope Haven");
        assertThat(created.getItemNeeded()).isEqualTo("Wool Blankets");
        assertThat(created.getQuantity()).isEqualTo(30);
        assertThat(created.getUrgency()).isEqualTo(ShelterUrgency.MEDIUM);
        assertThat(created.getStatus()).isEqualTo(ShelterRequestStatus.OPEN);
        assertThat(created.getCreatedAt()).isEqualTo("2026-12-18T15:00:00Z");
    }

    @Test
    void listShelterRequests_withStatusFilter_passesEnum() {
        when(shelterRepository.findAll(ShelterRequestStatus.OPEN)).thenReturn(List.of());
        assertThat(shelterService.listShelterRequests("open")).isEmpty();
    }

    @Test
    void updateShelterRequest_emptyPayload_throwsValidationException() {
        assertThatThrownBy(() -> shelterService.updateShelterRequest("req-1", new UpdateShelterRequestDto()))
                .isInstanceOf(ValidationException.class);
    }

    @Test
    void updateShelterRequest_missingRecord_throwsNotFoundException() {
        UpdateShelterRequestDto dto = new UpdateShelterRequestDto();
        dto.setStatus("FULFILLED");

        when(shelterRepository.partialUpdate(
                eq("missing"), any(), any(), any(), eq(ShelterRequestStatus.FULFILLED), any(), anyBoolean(), any()))
                .thenThrow(ConditionalCheckFailedException.builder().build());

        assertThatThrownBy(() -> shelterService.updateShelterRequest("missing", dto))
                .isInstanceOf(NotFoundException.class)
                .satisfies(ex -> assertThat(((NotFoundException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.SHELTER_REQUEST_NOT_FOUND));
    }

    @Test
    void recordDonation_validRequest_returnsConfirmation() {
        DonateRequest req = new DonateRequest();
        req.setAmount(new BigDecimal("45.00"));
        req.setDonorName("  Sam ");
        req.setMessage(" Stay warm! ");

        when(donationRepository.create(any(Donation.class))).thenAnswer(inv -> inv.getArgument(0));

        DonateResponse resp = donationService.recordDonation(req);

        assertThat(resp.getDonationId()).isNotBlank();
        assertThat(resp.getAmount()).isEqualByComparingTo("45.00");
        assertThat(resp.getCurrency()).isEqualTo("USD");
        assertThat(resp.getMessage()).isEqualTo("Thank you! (mock donation recorded)");
    }

    @Test
    void recordDonation_invalidAmount_throwsValidationException() {
        DonateRequest req = new DonateRequest();
        req.setAmount(new BigDecimal("10.999"));

        assertThatThrownBy(() -> donationService.recordDonation(req))
                .isInstanceOf(ValidationException.class);
    }
}
