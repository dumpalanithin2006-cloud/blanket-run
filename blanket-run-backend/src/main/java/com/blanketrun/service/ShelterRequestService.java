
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
            statusFilter = Validator.parseEnum(
                    statusParam, ShelterRequestStatus.class, "status");
        }

        return repository.findAll(statusFilter);
    }

    public ShelterRequest createShelterRequest(CreateShelterRequestDto dto) {
        String shelterName = Validator.requireNonBlank(
                dto.getShelterName(), "shelterName",
                1, Validator.MAX_SHELTER_NAME_LENGTH);

        String itemNeeded = dto.getItemNeeded();

        if (itemNeeded == null || itemNeeded.isBlank()) {
            itemNeeded = dto.getItemType();
        }

        itemNeeded = Validator.requireNonBlank(
                itemNeeded, "itemNeeded",
                1, Validator.MAX_ITEM_NEEDED_LENGTH);

        String itemType = optionalItemType(dto.getItemType());

        // Location is optional for backward compatibility.
        String location = dto.getLocation();

        if (location != null && !location.isBlank()) {
            location = location.trim();

            if (location.length() > 200) {
                throw new ValidationException(
                        "location must not exceed 200 characters.");
            }
        } else {
            location = null;
        }

        int quantity = Validator.requirePositiveInt(
                dto.getQuantity(), "quantity", 1, MAX_QUANTITY);

        ShelterUrgency urgency = ShelterUrgency.MEDIUM;

        if (dto.getUrgency() != null && !dto.getUrgency().isBlank()) {
            urgency = Validator.parseEnum(
                    dto.getUrgency(), ShelterUrgency.class, "urgency");
        }

        String notes = Validator.optionalTrimmed(
                dto.getNotes(), "notes", Validator.MAX_NOTES_LENGTH);

        String nowIso = DateTimeFormatter.ISO_INSTANT.format(clock.instant());

        ShelterRequest request = new ShelterRequest();
        request.setId(UUID.randomUUID().toString());
        request.setShelterName(shelterName);
        request.setItemNeeded(itemNeeded);
        request.setItemType(itemType);
        request.setLocation(location);
        request.setQuantity(quantity);
        request.setUrgency(urgency);
        request.setStatus(ShelterRequestStatus.OPEN);
        request.setNotes(notes);
        request.setCreatedAt(nowIso);
        request.setUpdatedAt(nowIso);

        return repository.create(request);
    }

    public ShelterRequest updateShelterRequest(
            String id, UpdateShelterRequestDto dto) {

        String validId = Validator.requireNonBlank(
                id, "id", 1, Validator.MAX_ID_LENGTH);

        String itemNeeded = dto.getItemNeeded() != null
                ? Validator.requireNonBlank(
                        dto.getItemNeeded(), "itemNeeded",
                        1, Validator.MAX_ITEM_NEEDED_LENGTH)
                : null;

        String itemType = dto.getItemType() != null
                ? optionalItemType(dto.getItemType())
                : null;

        String location = dto.getLocation() != null
                ? Validator.requireNonBlank(dto.getLocation(), "location", 1, 200)
                : null;

        Integer quantity = dto.getQuantity() != null
                ? Validator.requirePositiveInt(
                        dto.getQuantity(), "quantity", 1, MAX_QUANTITY)
                : null;

        ShelterUrgency urgency = dto.getUrgency() != null
                ? Validator.parseEnum(
                        dto.getUrgency(), ShelterUrgency.class, "urgency")
                : null;

        ShelterRequestStatus status = dto.getStatus() != null
                ? Validator.parseEnum(
                        dto.getStatus(), ShelterRequestStatus.class, "status")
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
                            String.format(
                                    "notes must not exceed %d characters.",
                                    Validator.MAX_NOTES_LENGTH));
                }

                notes = trimmed;
            }
        }

        if (itemNeeded == null
                && itemType == null
                && location == null
                && quantity == null
                && urgency == null
                && status == null
                && !hasNotesField) {

            throw new ValidationException(
                    "At least one updatable field must be provided.");
        }

        String nowIso = DateTimeFormatter.ISO_INSTANT.format(clock.instant());

        try {
            // Use the original method when new fields are not being updated.
            if (itemType == null && location == null) {
                return repository.partialUpdate(
                        validId,
                        itemNeeded,
                        quantity,
                        urgency,
                        status,
                        notes,
                        clearNotes,
                        nowIso);
            }

            // Use the extended method when itemType or location is updated.
            return repository.partialUpdate(
                    validId,
                    itemNeeded,
                    itemType,
                    location,
                    quantity,
                    urgency,
                    status,
                    notes,
                    clearNotes,
                    nowIso);

        } catch (ConditionalCheckFailedException ex) {
            throw new NotFoundException(
                    ErrorCode.SHELTER_REQUEST_NOT_FOUND,
                    "Shelter request not found.");
        }
    }

    private String optionalItemType(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }

        String normalized = value.trim();

        if (!normalized.equalsIgnoreCase("Blankets")
                && !normalized.equalsIgnoreCase("Jackets")) {
            throw new ValidationException(
                    "itemType must be Blankets or Jackets.");
        }

        return normalized.equalsIgnoreCase("Blankets")
                ? "Blankets" : "Jackets";
    }
}
