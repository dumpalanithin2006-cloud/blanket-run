package com.blanketrun.dto;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class StatsResponseDto {
    private int blanketsDonated;
    private int jacketsDonated;
    private int totalDonated;
    private int deliveriesDone;
    private int claimedPickups;
    private int openRequests;
    private int pendingApprovals;
    private int activeVolunteers;
    private List<Map<String, Object>> collectionPoints = new ArrayList<>();
    private List<Map<String, Object>> volunteers = new ArrayList<>();

    public StatsResponseDto() {
    }

    public int getBlanketsDonated() { return blanketsDonated; }
    public void setBlanketsDonated(int blanketsDonated) { this.blanketsDonated = blanketsDonated; }

    public int getJacketsDonated() { return jacketsDonated; }
    public void setJacketsDonated(int jacketsDonated) { this.jacketsDonated = jacketsDonated; }

    public int getTotalDonated() { return totalDonated; }
    public void setTotalDonated(int totalDonated) { this.totalDonated = totalDonated; }

    public int getDeliveriesDone() { return deliveriesDone; }
    public void setDeliveriesDone(int deliveriesDone) { this.deliveriesDone = deliveriesDone; }

    public int getClaimedPickups() { return claimedPickups; }
    public void setClaimedPickups(int claimedPickups) { this.claimedPickups = claimedPickups; }

    public int getOpenRequests() { return openRequests; }
    public void setOpenRequests(int openRequests) { this.openRequests = openRequests; }

    public int getPendingApprovals() { return pendingApprovals; }
    public void setPendingApprovals(int pendingApprovals) { this.pendingApprovals = pendingApprovals; }

    public int getActiveVolunteers() { return activeVolunteers; }
    public void setActiveVolunteers(int activeVolunteers) { this.activeVolunteers = activeVolunteers; }

    public List<Map<String, Object>> getCollectionPoints() { return collectionPoints; }
    public void setCollectionPoints(List<Map<String, Object>> collectionPoints) { this.collectionPoints = collectionPoints; }

    public List<Map<String, Object>> getVolunteers() { return volunteers; }
    public void setVolunteers(List<Map<String, Object>> volunteers) { this.volunteers = volunteers; }
}
