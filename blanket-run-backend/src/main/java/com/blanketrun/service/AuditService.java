package com.blanketrun.service;

import com.blanketrun.model.AuditEntry;
import com.blanketrun.repository.AuditRepository;

import java.time.Clock;
import java.util.List;
import java.util.UUID;

public class AuditService {
    private final AuditRepository auditRepository;
    private final Clock clock;

    public AuditService(AuditRepository auditRepository, Clock clock) {
        this.auditRepository = auditRepository;
        this.clock = clock;
    }

    public AuditEntry record(String type, String actor, String message, String targetId) {
        String id = "AUD-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        long ts = clock.instant().toEpochMilli();
        AuditEntry entry = new AuditEntry(id, type, actor, message, targetId != null ? targetId : "", ts);
        return auditRepository.append(entry);
    }

    public List<AuditEntry> getAuditLog() {
        return auditRepository.findRecent();
    }
}
