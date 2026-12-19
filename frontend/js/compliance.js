/**
 * Blanket Run — Compliance & Verification Assistant (India NGO / Shelter KYC)
 * Strictly evaluates onboarding details and extracted document OCR/text across 5 rules
 * before a human admin gives final approval.
 */

const ENTITY_PAN_CODES = {
  Trust: "T",
  Society: "A",
  "Section 8 Company": "C"
};

function cleanStr(val) {
  return String(val || "").trim();
}

function normalizeName(name) {
  return cleanStr(name)
    .toLowerCase()
    .replace(/\b(registered|charitable|public|ngo|the)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function namesRoughlyMatch(orgName, targetText) {
  const normOrg = normalizeName(orgName);
  const normTarget = normalizeName(targetText);
  if (!normOrg || !normTarget) return false;
  if (normTarget.includes(normOrg)) return true;

  const tokens = normOrg.split(" ").filter((t) => t.length >= 3);
  if (!tokens.length) return false;
  return tokens.every((tok) => normTarget.includes(tok));
}

function extractPinCode(text) {
  const match = cleanStr(text).match(/\b([1-9][0-9]{5})\b/);
  return match ? match[1] : null;
}

function extractDateStatuses(text) {
  const raw = cleanStr(text)
    .toLowerCase()
    .replace(/\bcancelled\s+cheque\b/gi, " ");
  const hasExpiredWord = /\b(expired|lapsed|cancelled|revoked|suspended|invalid)\b/i.test(raw);
  const hasActiveWord = /\b(active|valid|provisional|in\s*force|approved)\b/i.test(raw);

  // Check AY / date year hints like "valid till 31-03-2024" or "2022-23"
  const yearMatches = [...raw.matchAll(/(?:valid\s*(?:upto|up\s*to|till|until)|expires?\s*(?:on)?)\D{0,15}(20\d{2})/gi)];
  const currentYear = new Date().getFullYear();
  let expiredByYear = false;
  for (const m of yearMatches) {
    const yr = Number(m[1]);
    if (yr && yr < currentYear) {
      expiredByYear = true;
    }
  }
  return { hasExpiredWord, hasActiveWord, expiredByYear };
}

/**
 * Evaluate all 5 strict compliance rules against an onboarding application.
 * @param {Object} app
 */
export function evaluateCompliance(app = {}) {
  const orgName = cleanStr(app.orgName || app.shelterName);
  const entityType = cleanStr(app.entityType || "Trust");
  const regNumber = cleanStr(app.regNumber);
  const darpanId = cleanStr(app.darpanId);
  const panNumber = cleanStr(app.panNumber).toUpperCase();
  const cert80g = cleanStr(app.cert80g);
  const cert12a = cleanStr(app.cert12a);
  const bankAccountName = cleanStr(app.bankAccountName);
  const bankAccountNumber = cleanStr(app.bankAccountNumber);
  const ifsc = cleanStr(app.ifsc).toUpperCase();
  const bankDetailsCombined = cleanStr(
    app.bankDetails || [bankAccountName, bankAccountNumber, ifsc].filter(Boolean).join(" / ")
  );
  const address = cleanStr(app.address || app.location);
  const contactInfo = cleanStr(app.contactInfo);
  const docText = cleanStr(app.extractedDocumentTexts);

  const redFlags = [];
  let blurOrMissingCount = 0;

  if (!docText || docText.length < 25) {
    blurOrMissingCount += 1;
    redFlags.push("Uploaded document OCR/text is missing or too sparse to verify certificates.");
  } else if (/\b(blurry|unreadable|illegible|corrupt|low\s*resolution)\b/i.test(docText)) {
    blurOrMissingCount += 1;
    redFlags.push("OCR indicates one or more uploaded document scans are blurry or illegible.");
  }

  // ---- Rule 1: Entity & Name Match / Legal Registration Proof ----
  const validEntity = ["Trust", "Society", "Section 8 Company"].includes(entityType);
  const darpanOk = /^[A-Z]{2}\/\d{4}\/\d{5,9}$/i.test(darpanId);
  const regOk = regNumber.length >= 4;
  const regDocHasOrg = docText ? namesRoughlyMatch(orgName, docText) : false;

  let rule1Pass = false;
  let rule1Note = "";

  if (!orgName || !validEntity || !regOk) {
    rule1Note = "Missing organization name, entity type, or legal registration number.";
    redFlags.push("Incomplete legal registration details (Registration Number / Entity Type missing).");
  } else if (!darpanOk) {
    rule1Note = `Registration ${regNumber} present, but NGO Darpan ID (${darpanId || "missing"}) is missing or malformed (expected format: TN/YYYY/NNNNNNN).`;
    redFlags.push(`Invalid or missing NGO Darpan ID (${darpanId || "none"}).`);
  } else if (docText && !regDocHasOrg) {
    rule1Note = `Organization name "${orgName}" does not consistently appear across uploaded document OCR text.`;
    redFlags.push(`Name mismatch: "${orgName}" not clearly matched in uploaded certificate OCR text.`);
  } else if (!docText) {
    rule1Note = `Registration ${regNumber} & Darpan ${darpanId} provided, but OCR registration proof text is missing.`;
  } else {
    rule1Pass = true;
    rule1Note = `${entityType} registration (${regNumber}) and NGO Darpan ID (${darpanId}) match "${orgName}".`;
  }

  // ---- Rule 2: PAN Validation (Non-Individual: 4th char T / A / C, never P) ----
  const panFormatOk = /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panNumber);
  const fourthChar = panFormatOk ? panNumber[3] : "";
  const expectedChar = ENTITY_PAN_CODES[entityType];
  let rule2Pass = false;
  let rule2Note = "";

  if (!panFormatOk) {
    rule2Note = `PAN "${panNumber || "missing"}" does not match valid 10-character Indian PAN format.`;
    redFlags.push(`Invalid or missing PAN number (${panNumber || "none"}).`);
  } else if (fourthChar === "P") {
    rule2Note = `CRITICAL: 4th character of PAN (${panNumber}) is 'P' (Individual/Personal PAN). Must be organizational ('T', 'A', or 'C').`;
    redFlags.push(`Personal PAN detected (${panNumber} has 4th letter 'P') — high compliance risk.`);
  } else if (!["T", "A", "C"].includes(fourthChar)) {
    rule2Note = `PAN 4th character '${fourthChar}' is not a valid non-profit entity code (expected T, A, or C).`;
    redFlags.push(`Unsupported PAN entity code '${fourthChar}' in ${panNumber}.`);
  } else if (expectedChar && fourthChar !== expectedChar) {
    rule2Note = `Entity type is ${entityType} (expected '${expectedChar}'), but PAN ${panNumber} has 4th letter '${fourthChar}'.`;
    redFlags.push(`Entity-PAN mismatch: ${entityType} paired with PAN code '${fourthChar}'.`);
  } else if (docText && !docText.toUpperCase().includes(panNumber)) {
    rule2Note = `Valid ${entityType} PAN (${panNumber}, 4th letter '${fourthChar}'), but PAN number not confirmed in uploaded OCR text.`;
    redFlags.push(`PAN ${panNumber} missing from uploaded document OCR text.`);
  } else {
    rule2Pass = true;
    rule2Note = `Organizational PAN ${panNumber} verified (4th char '${fourthChar}' matches ${entityType}).`;
  }

  // ---- Rule 3: 12A / 80G Tax Exemption Validity ----
  const dateStatus = extractDateStatuses(
    `${cert80g} ${cert12a} ${docText}`
  );
  let rule3Status = "Fail"; // Pass | Fail | Not Applicable
  let rule3Note = "";

  const noTaxIds = !cert80g && !cert12a;
  if (noTaxIds) {
    rule3Status = "Not Applicable";
    rule3Note = "12A / 80G certificate numbers not submitted (eligible for blanket gear receipt, not 80G tax-exempt receipts).";
  } else if (dateStatus.hasExpiredWord || dateStatus.expiredByYear) {
    rule3Status = "Fail";
    rule3Note = "80G / 12A certificate appears expired, lapsed, or revoked in application/OCR text.";
    redFlags.push("Expired or revoked 12A / 80G certificate detected.");
  } else if (!cert12a || !cert80g) {
    rule3Status = "Fail";
    rule3Note = `Partial exemption filing (${cert80g ? "80G provided" : "80G missing"}, ${cert12a ? "12A provided" : "12A missing"}).`;
    redFlags.push("Incomplete 12A / 80G certificate pair.");
  } else if (!docText || (!dateStatus.hasActiveWord && !docText.toUpperCase().includes(cert80g.toUpperCase().slice(0, 6)))) {
    rule3Status = "Fail";
    rule3Note = "12A/80G numbers entered, but active status could not be confirmed from uploaded certificate text.";
    redFlags.push("80G/12A certificate active validity unconfirmed in OCR document.");
  } else {
    rule3Status = "Pass";
    rule3Note = `Both 12A (${cert12a}) and 80G (${cert80g}) appear active and in good standing.`;
  }

  // ---- Rule 4: Bank Account Verification ----
  const acctNumMatch = bankDetailsCombined.match(/\b\d{9,18}\b/);
  const acctNum = bankAccountNumber || (acctNumMatch ? acctNumMatch[0] : "");
  const ifscMatch = bankDetailsCombined.match(/\b([A-Z]{4}0[A-Z0-9]{6})\b/i);
  const resolvedIfsc = ifsc || (ifscMatch ? ifscMatch[1].toUpperCase() : "");
  const acctTypeMatch = /\b(current|savings)\b/i.test(`${bankDetailsCombined} ${docText}`);
  const acctHolderSource = bankAccountName || bankDetailsCombined;
  const bankNameMatchesOrg = namesRoughlyMatch(orgName, acctHolderSource) &&
    (!docText || namesRoughlyMatch(orgName, docText) || docText.includes(acctNum));
  const looksPersonalBank = /\b(personal|proprietor|mr\.|mrs\.|ms\.|s\/o|d\/o)\b/i.test(`${bankDetailsCombined} ${docText}`);

  let rule4Pass = false;
  let rule4Note = "";

  if (!acctNum || !resolvedIfsc) {
    rule4Note = "Missing clear bank account number or valid 11-character IFSC code.";
    redFlags.push("Cancelled cheque / bank details missing clear account number or IFSC code.");
  } else if (looksPersonalBank || !namesRoughlyMatch(orgName, acctHolderSource)) {
    rule4Note = `Bank account holder ("${bankAccountName || bankDetailsCombined}") does not match registered organization "${orgName}".`;
    redFlags.push(`Bank account name mismatch or personal account suspected ("${bankAccountName || "unknown"}").`);
  } else if (docText && acctNum && !docText.replace(/\s+/g, "").includes(acctNum.slice(-4))) {
    rule4Note = `IFSC ${resolvedIfsc} valid, but cancelled cheque OCR does not confirm account ending ${acctNum.slice(-4)}.`;
    redFlags.push("Uploaded cancelled cheque OCR does not match declared bank account number.");
  } else {
    rule4Pass = true;
    rule4Note = `${acctTypeMatch ? "Current/Savings account" : "Organization account"} in "${orgName}" verified (A/C ending ${acctNum.slice(-4)}, IFSC ${resolvedIfsc}).`;
  }

  // ---- Rule 5: Physical Address (w/ PIN) & Contact Authenticity ----
  const pinInAddress = extractPinCode(address);
  const hasPhoneOrEmail =
    /(\+91|0?\d{10}|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i.test(contactInfo);
  const pinInDoc = docText ? extractPinCode(docText) : null;
  const pinMatchesDoc = !pinInDoc || !pinInAddress || pinInDoc === pinInAddress;

  let rule5Pass = false;
  let rule5Note = "";

  if (!address || !pinInAddress) {
    rule5Note = "Physical address is incomplete or missing a valid 6-digit Indian PIN code.";
    redFlags.push("Incomplete physical address (missing 6-digit PIN code).");
  } else if (!hasPhoneOrEmail) {
    rule5Note = "Authorized contact info is missing a valid phone number or email.";
    redFlags.push("Missing verifiable authorized contact phone or email.");
  } else if (!pinMatchesDoc) {
    rule5Note = `Address PIN code (${pinInAddress}) conflicts with registration document PIN (${pinInDoc}).`;
    redFlags.push(`Address PIN mismatch: application has ${pinInAddress}, document OCR shows ${pinInDoc}.`);
  } else {
    rule5Pass = true;
    rule5Note = `Address with PIN ${pinInAddress} and authorized contact (${contactInfo}) are consistent.`;
  }

  const checklist = [
    { key: "Legal Registration Proof", status: rule1Pass ? "Pass" : "Fail", note: rule1Note },
    { key: "Organizational PAN (Non-Individual)", status: rule2Pass ? "Pass" : "Fail", note: rule2Note },
    { key: "12A / 80G Status", status: rule3Status, note: rule3Note },
    { key: "Bank Account Name Match", status: rule4Pass ? "Pass" : "Fail", note: rule4Note },
    { key: "Address & Contact Consistency", status: rule5Pass ? "Pass" : "Fail", note: rule5Note }
  ];

  const passedCount = checklist.filter((c) => c.status === "Pass").length;

  let recommendedStatus = "NEEDS CLARIFICATION";
  let suggestedAction = "Request clearer documents or resolve listed discrepancies before approval.";

  const hasHighRisk =
    fourthChar === "P" ||
    looksPersonalBank ||
    (!rule2Pass && !rule4Pass) ||
    passedCount <= 2;

  if (hasHighRisk) {
    recommendedStatus = "REJECT - HIGH RISK";
    suggestedAction = fourthChar === "P"
      ? "Reject application — individual ('P') PAN cannot be approved for an institutional NGO/shelter drive."
      : "Reject or escalate for manual audit — major PAN, bank account, or entity discrepancies detected.";
  } else if (passedCount === 5 || (passedCount === 4 && rule3Status === "Not Applicable")) {
    recommendedStatus = "READY FOR APPROVAL";
    suggestedAction = `Cross-check NGO Darpan ID (${darpanId}) on ngodarpan.gov.in and click Approve.`;
  } else {
    recommendedStatus = "NEEDS CLARIFICATION";
    if (blurOrMissingCount > 0 || !rule4Pass) {
      suggestedAction = "Request a clearer cancelled cheque / registration scan showing organization name and IFSC.";
    } else if (rule3Status === "Fail") {
      suggestedAction = "Ask the shelter representative to upload renewed/active 12A and 80G certificates.";
    } else {
      suggestedAction = "Ask the shelter to clarify the flagged spelling or PIN code discrepancy before clicking Approve.";
    }
  }

  return {
    orgName: orgName || "Unnamed Organization",
    entityType,
    recommendedStatus,
    score: passedCount,
    total: 5,
    checklist,
    redFlags,
    suggestedAction,
    evaluatedAt: Date.now()
  };
}

/**
 * Generates the exact structured verification text format for admin review/export.
 */
export function formatComplianceSummaryText(result) {
  const lines = [
    `• Recommended Status: ${result.recommendedStatus}`,
    `• Document Match Score: (${result.score}/${result.total} Checks Passed)`,
    `• Checklist Breakdown:`,
    ...result.checklist.map((item) => {
      const box = item.status === "Pass" ? "[x]" : "[ ]";
      return `\t• ${box} ${item.key}: ${item.status} — ${item.note}`;
    }),
    `• Red Flags / Discrepancies: ${result.redFlags.length ? result.redFlags.join(" | ") : "None detected."}`,
    `• Suggested Action for Admin: ${result.suggestedAction}`
  ];
  return lines.join("\n");
}

export const SAMPLE_COMPLIANCE_APPLICATIONS = [
  {
    id: "clean-trust",
    label: "Clean Application (Trust — Ready)",
    orgName: "Sneha Charitable Trust",
    entityType: "Trust",
    regNumber: "TN-CBE-TR-2019-0418",
    darpanId: "TN/2020/0264819",
    panNumber: "AABTS4921K",
    cert80g: "AABTS4921KF20221",
    cert12a: "AABTS4921KE20214",
    bankAccountName: "Sneha Charitable Trust",
    bankAccountNumber: "38910420001874",
    ifsc: "SBIN0004512",
    address: "14B Kamarajar Road, Singanallur, Coimbatore, Tamil Nadu 641005",
    contactInfo: "+91 98422 77810 / trustee@snehatrust.org",
    extractedDocumentTexts:
      "FORM 10AC 12A CERTIFICATE No AABTS4921KE20214 ACTIVE VALID UNTIL 2027 — SNEHA CHARITABLE TRUST — REG NO TN-CBE-TR-2019-0418 — DARPAN ID TN/2020/0264819 — 80G CERTIFICATE No AABTS4921KF20221 ACTIVE IN FORCE — PAN CARD: SNEHA CHARITABLE TRUST AABTS4921K — CANCELLED CHEQUE CURRENT ACCOUNT A/C 38910420001874 IFSC SBIN0004512 SNEHA CHARITABLE TRUST — 14B KAMARAJAR ROAD SINGANALLUR COIMBATORE 641005"
  },
  {
    id: "clarify-cheque",
    label: "Expired 80G & Missing Cheque IFSC (Needs Clarification)",
    orgName: "Karuna Welfare Society",
    entityType: "Society",
    regNumber: "SOC-CBE-882/2018",
    darpanId: "TN/2019/0182204",
    panNumber: "AAAAK3318M",
    cert80g: "AAAAK3318MF20201",
    cert12a: "AAAAK3318ME20198",
    bankAccountName: "Karuna Welfare Society",
    bankAccountNumber: "914020048192011",
    ifsc: "",
    address: "28 Avinashi Road, Peelamedu, Coimbatore 641004",
    contactInfo: "+91 98431 44012",
    extractedDocumentTexts:
      "SOCIETY REGISTRATION CERTIFICATE SOC-CBE-882/2018 KARUNA WELFARE SOCIETY — PAN AAAAK3318M — 80G CERTIFICATE AAAAK3318MF20201 EXPIRED VALID TILL 31-03-2023 — CANCELLED CHEQUE SCAN BLURRY IFSC UNREADABLE — 28 AVINASHI ROAD PEELAMEDU COIMBATORE 641004"
  },
  {
    id: "high-risk-personal",
    label: "Personal PAN & Personal Bank Account (Reject - High Risk)",
    orgName: "Aasha Night Shelter Home",
    entityType: "Trust",
    regNumber: "TR-112/2023",
    darpanId: "MISSING",
    panNumber: "AFZPK7192R",
    cert80g: "",
    cert12a: "",
    bankAccountName: "Mr. Ramesh Kumar (Personal Savings)",
    bankAccountNumber: "50100239184421",
    ifsc: "HDFC0001022",
    address: "Near Bus Stand, Ukkadam, Coimbatore",
    contactInfo: "ramesh88",
    extractedDocumentTexts:
      "PAN CARD: RAMESH KUMAR AFZPK7192R — SAVINGS ACCOUNT MR RAMESH KUMAR PERSONAL A/C 50100239184421 HDFC0001022"
  }
];
