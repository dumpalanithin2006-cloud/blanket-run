package com.blanketrun.service;

import com.blanketrun.dto.DonateRequest;
import com.blanketrun.dto.DonateResponse;
import com.blanketrun.model.Donation;
import com.blanketrun.repository.DonationRepository;
import com.blanketrun.util.Validator;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

public class DonationService {
    public static final String DEFAULT_CURRENCY = "USD";
    public static final String MOCK_CONFIRMATION_MESSAGE = "Thank you! (mock donation recorded)";

    private final DonationRepository repository;
    private final Clock clock;

    public DonationService(DonationRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    public DonateResponse recordDonation(DonateRequest request) {
        BigDecimal amount = Validator.validateDonationAmount(request.getAmount());
        String donorName = Validator.optionalTrimmed(
                request.getDonorName(), "donorName", Validator.MAX_DONOR_NAME_LENGTH);
        String message = Validator.optionalTrimmed(
                request.getMessage(), "message", Validator.MAX_MESSAGE_LENGTH);

        String donationId = UUID.randomUUID().toString();
        String nowIso = DateTimeFormatter.ISO_INSTANT.format(clock.instant());

        Donation donation = new Donation();
        donation.setDonationId(donationId);
        donation.setDonorName(donorName);
        donation.setAmount(amount);
        donation.setCurrency(DEFAULT_CURRENCY);
        donation.setMessage(message);
        donation.setCreatedAt(nowIso);

        repository.create(donation);

        return new DonateResponse(donationId, amount, DEFAULT_CURRENCY, MOCK_CONFIRMATION_MESSAGE);
    }
}
