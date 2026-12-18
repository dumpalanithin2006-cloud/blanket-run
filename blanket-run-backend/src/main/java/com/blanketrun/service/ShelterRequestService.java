package com.blanketrun.service;

import com.blanketrun.dto.CreateShelterRequestDto;
import com.blanketrun.dto.UpdateShelterRequestDto;
import com.blanketrun.exception.ErrorCode;
import com.blanketrun.exception.NotFoundException;
import com.blanketrun.exception.ValidationException;
import com.blanketrun.model.ShelterRequest;
import com.blanketrun.model.ShelterRequestStatus;
import com.blanketrun.model.ShelterUrgency;
import com.blanketrun.repository.ShelterRequestRepository;
import com.blanketrun.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;

import java.time.Clock;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

public class ShelterRequestService {
    private static final int MAX_QUANTITY = 100_000;

    private final ShelterRequestRepository repository;
    private final Clock clock;

    public ShelterRequestService(ShelterRequestRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    public List<ShelterRequest> listShelterRequests(String statusParam) {
        ShelterRequestStatus statusFilter = null;
        if (statusParam != null && !statusParam.isBlank()) {
            statusFilter = Validator.parseEnum(statusParam, ShelterRequestStatus.class, "status");
        }
        return repository.findAll(statusFilter);
    }

    public ShelterRequest createShelterRequest(CreateShelterRequestDto dto) {
        String shelterName = Validator.requireNonBlank(
                dto.getShelterName(), "shelterName", 1, Validator.MAX_SHELTER_NAME_LENGTH);
        String itemNeeded = Validator.requireNonBlank(
                dto.getItemNeeded(), "itemNeeded", 1, Validator.MAX_ITEM_NEEDED_LENGTH);
        int quantity = Validator.requirePositiveInt(dto.getQuantity(), "quantity", 1, MAX_QUANTITY);

        ShelterUrgency urgency = ShelterUrgency.MEDIUM;
        if (dto.getUrgency() != null && !dto.getUrgency().isBlank()) {
            urgency = Validator.parseEnum(dto.getUrgency(), ShelterUrgency.class, "urgency");
        }

        String notes = Validator.optionalTrimmed(dto.getNotes(), "notes", Validator.MAX_NOTES_LENGTH);
        String nowIso = DateTimeFormatter.ISO_INSTANT.format(clock.instant());

        ShelterRequest request = new ShelterRequest();
        request.setId(UUID.randomUUID().toString());
        request.setShelterName(shelterName);
        request.setItemNeeded(itemNeeded);
        request.setQuantity(quantity);
        request.setUrgency(urgency);
        request.setStatus(ShelterRequestStatus.OPEN);
        request.setNotes(notes);
        request.setCreatedAt(nowIso);
        request.setUpdatedAt(nowIso);

        return repository.create(request);
    }

    public ShelterRequest updateShelterRequest(String id, UpdateShelterRequestDto dto) {
        String validId = Validator.requireNonBlank(id, "id", 1, Validator.MAX_ID_LENGTH);

        String itemNeeded = dto.getItemNeeded() != null
                ? Validator.requireNonBlank(dto.getItemNeeded(), "itemNeeded", 1, Validator.MAX_ITEM_NEEDED_LENGTH)
                : null;
        Integer quantity = dto.getQuantity() != null
                ? Validator.requirePositiveInt(dto.getQuantity(), "quantity", 1, MAX_QUANTITY)
                : null;
        ShelterUrgency urgency = dto.getUrgency() != null
                ? Validator.parseEnum(dto.getUrgency(), ShelterUrgency.class, "urgency")
                : null;
        ShelterRequestStatus status = dto.getStatus() != null
                ? Validator.parseEnum(dto.getStatus(), ShelterRequestStatus.class, "status")
                : null;

        boolean hasNotesField = dto.getNotes() != null;
        boolean clearNotes = false;
        String notes = null;
        if (hasNotesField) {
            String trimmed = dto.getNotes().trim();
            if (trimmed.isEmpty()) {
                clearNotes = true;
            } else {
                if (trimmed.length() > Validator.MAX_NOTES_LENGTH) {
                    throw new ValidationException(
                            String.format("notes must not exceed %d characters.", Validator.MAX_NOTES_LENGTH));
                }
                notes = trimmed;
            }
        }

        if (itemNeeded == null && quantity == null && urgency == null && status == null && !hasNotesField) {
            throw new ValidationException(
                    "At least one updatable field (itemNeeded, quantity, urgency, status, notes) must be provided.");
        }

        String nowIso = DateTimeFormatter.ISO_INSTANT.format(clock.instant());
        try {
            return repository.partialUpdate(validId, itemNeeded, quantity, urgency, status, notes, clearNotes, nowIso);
        } catch (ConditionalCheckFailedException ex) {
            throw new NotFoundException(ErrorCode.SHELTER_REQUEST_NOT_FOUND, "Shelter request not found.");
        }
    }
}
