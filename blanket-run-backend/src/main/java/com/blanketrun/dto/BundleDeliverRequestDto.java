package com.blanketrun.dto;

public class BundleDeliverRequestDto {
    private DeliveryProofDto proof;

    public BundleDeliverRequestDto() {
    }

    public DeliveryProofDto getProof() { return proof; }
    public void setProof(DeliveryProofDto proof) { this.proof = proof; }
}
