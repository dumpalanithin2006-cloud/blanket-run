package com.blanketrun.model;

public class AuditEntry {
    private String id;
    private String type;
    private String actor;
    private String message;
    private String targetId;
    private Long timestamp;

    public AuditEntry() {
    }

    public AuditEntry(String id, String type, String actor, String message, String targetId, Long timestamp) {
        this.id = id;
        this.type = type;
        this.actor = actor;
        this.message = message;
        this.targetId = targetId;
        this.timestamp = timestamp;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public String getActor() { return actor; }
    public void setActor(String actor) { this.actor = actor; }

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }

    public String getTargetId() { return targetId; }
    public void setTargetId(String targetId) { this.targetId = targetId; }

    public Long getTimestamp() { return timestamp; }
    public void setTimestamp(Long timestamp) { this.timestamp = timestamp; }
}
