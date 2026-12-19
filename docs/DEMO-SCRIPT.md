# Blanket Run — 3-Minute Demo Script

**Pre-Recording Setup (macOS Screen Recording: `Cmd + Shift + 5`, 1080p, keep total under 3:00)**
1. Start the local server (or open your deployed Amplify URL):
   `python3 -m http.server 8080 --directory frontend`
2. Open two browser windows side by side:
   - **Window A (Main / Ops):** `http://localhost:8080/?holdSeconds=30#/login`
   - **Window B (Volunteer 2 — Arjun):** `http://localhost:8080/?holdSeconds=30&volunteer=Arjun#/volunteer`

---

## Shot-by-Shot Timing & Exact Clicks

### 0:00 – 0:25 | Problem & 2-Step OTP Login
- **Window A:** Show `#/login`.
- **Narration:** *"Every winter, volunteer drivers waste trips claiming the same donation bundles, and shelters have no way to update counts once a driver is en route. Blanket Run solves both with atomic DynamoDB pickup locks and live mid-route alerts."*
- **Clicks:** Select **Admin** (or **Shelter**), enter name `"Priya Nair"` + phone `9842211041` -> click **Send Verification Code** -> click the **Auto-Fill** demo OTP pill -> click **Verify & Sign In**.

### 0:25 – 1:00 | Shelter Registers & Admin Approves
- **Window A:** Click **Shelters** in the top bar (`#/shelter`).
- **Narration:** *"Shelters request exact winter supplies with urgency levels. New requests wait for admin approval before volunteers see them."*
- **Clicks:** Enter Shelter Name `"Grace Night Shelter"`, Location `"Peelamedu, Coimbatore"`, select **Blankets**, quantity `30`, urgency **URGENT** -> click **Submit Shelter Request**. Show `"Pending admin approval"` badge.
- **Clicks:** Click **Admin** (`#/admin`) -> in **Shelter Approvals Queue**, click **Approve** on `Grace Night Shelter` -> point out the **Undo** toast and live Audit Log entry.

### 1:00 – 1:50 | Two Volunteers Race for One Bundle
- **Window A:** Click **Volunteer** (`#/volunteer`) -> click **Switch volunteer** -> select **Ravi (Car)** -> **Start Volunteering**.
- **Narration:** *"Now watch two volunteers race for the exact same 30-blanket bundle (`BND-301`) for Anbu Shelter. Our backend uses a single DynamoDB conditional write so only one volunteer can ever win."*
- **Clicks:** Click **Claim Pickup** on `BND-301` in **Window A (Ravi)** and immediately click **Claim Pickup** on `BND-301` in **Window B (Arjun)**.
- **On Screen:** **Window A** animates into `"Claimed by you"` with the live countdown ring (`00:30` because `?holdSeconds=30`); **Window B** shakes and shows `"Ravi just claimed this"`.

### 1:50 – 2:25 | Mid-Route Shelter Edit (`Needs review`) & Delivery
- **Window A:** Switch to **Shelters** (`#/shelter`) -> click **Edit** on `Anbu Shelter (REQ-201)` -> change quantity from `50` to `35` -> click **Save changes**.
- **Window A:** Switch back to **Volunteer** (`#/volunteer`) (or switch Window B if Arjun won).
- **Narration:** *"If a shelter's headcount changes mid-route, DynamoDB Streams flags the active driver with an orange Needs Review alert showing old and new quantities."*
- **Clicks:** Point out **`Needs review — was 50, now 35`** -> click **Got it** -> click **Picked up** -> click **Delivered** (attach drop-off proof photo).

### 2:25 – 2:45 | Stock Heat View
- **Window A:** Click **Relief Map** (`#/map`) -> toggle **Stock heat view** -> click **Race Course Civic Center** (`CP-4`).
- **Narration:** *"Coordinators see live collection hub stock levels, urgent shelter pulses, active routes, and stale-data warnings."*

### 2:45 – 3:00 | Architecture & Race Proof
- **Window A:** Click **Admin** (`#/admin`) -> click **Trigger 20 parallel claims** (shows `1 Winner / 19 Rejected`) -> switch to **Profile** (`#/profile`) showing the AWS Amplify -> API Gateway -> Lambda -> DynamoDB architecture.
- **Narration:** *"Built on AWS Amplify, API Gateway, Java 17 Lambdas, DynamoDB conditional locks, and DynamoDB Streams—zero double-claims, ready for winter relief."*
