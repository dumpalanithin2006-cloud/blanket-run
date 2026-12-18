package com.blanketrun.util;

import com.blanketrun.dto.ClaimRequest;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.exception.ValidationException;
import com.blanketrun.model.ShelterUrgency;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ValidatorTest {

    @Test
    void parseJson_validBody_trimsAndParses() {
        ClaimRequest req = Validator.parseJson(
                "{\"pickupId\":\"pickup-1\",\"volunteerName\":\"Alice\"}", ClaimRequest.class);
        assertThat(req.getPickupId()).isEqualTo("pickup-1");
        assertThat(req.getVolunteerName()).isEqualTo("Alice");
    }

    @Test
    void parseJson_missingBody_throwsValidationError() {
        assertThatThrownBy(() -> Validator.parseJson("   ", ClaimRequest.class))
                .isInstanceOf(ValidationException.class)
                .satisfies(ex -> {
                    ValidationException ve = (ValidationException) ex;
                    assertThat(ve.getStatusCode()).isEqualTo(400);
                    assertThat(ve.getErrorCode()).isEqualTo(ErrorCode.VALIDATION_ERROR);
                });
    }

    @Test
    void parseJson_malformedJson_throwsInvalidJson() {
        assertThatThrownBy(() -> Validator.parseJson("{bad json", ClaimRequest.class))
                .isInstanceOf(ValidationException.class)
                .satisfies(ex -> {
                    ValidationException ve = (ValidationException) ex;
                    assertThat(ve.getStatusCode()).isEqualTo(400);
                    assertThat(ve.getErrorCode()).isEqualTo(ErrorCode.INVALID_JSON);
                });
    }

    @Test
    void requireNonBlank_trimsAndEnforcesLength() {
        assertThat(Validator.requireNonBlank("  Alice  ", "volunteerName", 2, 60)).isEqualTo("Alice");

        assertThatThrownBy(() -> Validator.requireNonBlank("A", "volunteerName", 2, 60))
                .isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> Validator.requireNonBlank("a".repeat(61), "volunteerName", 2, 60))
                .isInstanceOf(ValidationException.class);
    }

    @Test
    void validateDonationAmount_enforcesBoundsAndScale() {
        assertThat(Validator.validateDonationAmount(new BigDecimal("25.50")))
                .isEqualByComparingTo("25.50");
        assertThat(Validator.validateDonationAmount(new BigDecimal("100000")))
                .isEqualByComparingTo("100000");

        assertThatThrownBy(() -> Validator.validateDonationAmount(BigDecimal.ZERO))
                .isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> Validator.validateDonationAmount(new BigDecimal("-5")))
                .isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> Validator.validateDonationAmount(new BigDecimal("100000.01")))
                .isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> Validator.validateDonationAmount(new BigDecimal("12.345")))
                .isInstanceOf(ValidationException.class);
    }

    @Test
    void parseEnum_isCaseInsensitiveAndRejectsInvalidValues() {
        assertThat(Validator.parseEnum(" high ", ShelterUrgency.class, "urgency"))
                .isEqualTo(ShelterUrgency.HIGH);
        assertThatThrownBy(() -> Validator.parseEnum("CRITICAL", ShelterUrgency.class, "urgency"))
                .isInstanceOf(ValidationException.class);
    }

    @Test
    void requirePathParam_rejectsMissing() {
        assertThatThrownBy(() -> Validator.requirePathParam(Map.of(), "id", 64))
                .isInstanceOf(ValidationException.class);
    }
}
