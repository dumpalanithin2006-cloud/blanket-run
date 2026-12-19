package com.blanketrun.dto;

public class DeliveryProofDto {
    private String dataUrl;
    private String fileName;
    private String note;
    private Long uploadedAt;

    public DeliveryProofDto() {
    }

    public String getDataUrl() { return dataUrl; }
    public void setDataUrl(String dataUrl) { this.dataUrl = dataUrl; }

    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }

    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }

    public Long getUploadedAt() { return uploadedAt; }
    public void setUploadedAt(Long uploadedAt) { this.uploadedAt = uploadedAt; }
}
