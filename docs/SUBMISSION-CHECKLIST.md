# WeMakeDevs Winter Hacks — Submission Checklist

**Hard Deadline:** Tonight, **12:00 AM IST** (Recommended finish & submit time: **11:00 PM IST**)

- [x] **Code & Mock Fallback Ready:** `frontend/js/config.js` set to `API_MODE = "mock"` with working 2-step OTP login, donor/shelter/admin/volunteer flows, race lock, mid-route `Needs review`, photo proof, and Coimbatore map.
- [x] **Backend Compiled & Tested:** `mvn -B test` (50/50 tests pass) and `mvn -q clean package` succeed in `blanket-run-backend/`.
- [x] **Documentation Pack:** `README.md`, `docs/WRITEUP.md`, `docs/DEMO-SCRIPT.md`, `docs/known-issues.md` written.
- [x] **Amplify Manual Zip Built:** `frontend.zip` created with `index.html` at root (gitignored).
- [ ] **GitHub Repo Push:** Push your final reviewed commit (`git status` first, ensure no secrets or `frontend.zip` / `target/` / `.aws-sam/` are staged) and copy your public GitHub repo URL.
- [ ] **AWS SAM + Amplify Live Deploy (Optional if time permits before 11:00 PM IST):**
  - Install AWS CLI v2 + SAM CLI, run `aws configure` (`ap-south-1`), run `sam validate --lint && sam build && sam deploy --guided`.
  - Update `API_BASE_URL` and `API_MODE = "live"` in `frontend/js/config.js`, re-zip `frontend/`, and deploy via **AWS Amplify Hosting -> Deploy without Git** (`frontend.zip`).
- [ ] **3-Minute Demo Video:** Record following `docs/DEMO-SCRIPT.md` (1080p, under 3:00), upload to YouTube (Unlisted) or Loom/Drive.
- [ ] **Project Write-Up:** Copy text from `docs/WRITEUP.md` into the WeMakeDevs submission form.
- [ ] **Student Verification:** Verify student status at **AWS Builder Center** / hackathon portal if required.
- [ ] **Submit:** Paste GitHub repo URL, live URL (Amplify or local demo note), video link, and write-up before **12:00 AM IST** (target **11:00 PM IST**).
