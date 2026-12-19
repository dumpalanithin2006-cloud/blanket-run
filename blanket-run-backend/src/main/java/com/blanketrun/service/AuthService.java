package com.blanketrun.service;

import com.blanketrun.dto.RequestOtpDto;
import com.blanketrun.dto.RequestOtpResponseDto;
import com.blanketrun.dto.VerifyOtpDto;
import com.blanketrun.dto.VerifyOtpResponseDto;
import com.blanketrun.exception.TooManyRequestsException;
import com.blanketrun.exception.UnauthorizedException;
import com.blanketrun.exception.ValidationException;
import com.blanketrun.model.AuthChallenge;
import com.blanketrun.model.AuthSession;
import com.blanketrun.repository.AuthRepository;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.Base64;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * 2-step OTP authentication and opaque 32-byte SecureRandom Bearer session service.
 * Never logs OTPs, session tokens, or unmasked phone/email contacts.
 */
public class AuthService {
    private static final Logger LOG = LogManager.getLogger(AuthService.class);

    public static final int OTP_EXPIRY_SECONDS = 300;
    public static final int MAX_ATTEMPTS = 5;
    public static final int RATE_WINDOW_SECONDS = 600;
    public static final int MAX_REQUESTS_PER_WINDOW = 3;
    public static final long SESSION_TTL_SECONDS = 86_400L;
    public static final int SESSION_TOKEN_BYTES = 32;
    private static final String GENERIC_AUTH_ERROR = "Invalid or expired verification code.";
    private static final Set<String> VALID_ROLES = Set.of("donor", "shelter", "volunteer", "admin");

    private final AuthRepository authRepository;
    private final OtpDeliveryService deliveryService;
    private final AuditService auditService;
    private final Clock clock;
    private final String deliveryMode;
    private final SecureRandom secureRandom;

    public AuthService(
            AuthRepository authRepository,
            OtpDeliveryService deliveryService,
            AuditService auditService,
            Clock clock,
            String deliveryMode) {
        this.authRepository = authRepository;
        this.deliveryService = deliveryService;
        this.auditService = auditService;
        this.clock = clock;
        this.deliveryMode = (deliveryMode == null || deliveryMode.isBlank()) ? "demo" : deliveryMode.trim().toLowerCase();
        this.secureRandom = new SecureRandom();
    }

    public RequestOtpResponseDto requestOtp(RequestOtpDto dto) {
        if (dto == null) {
            throw new ValidationException("Request body is required.");
        }
        String normalizedContact = normalizeContact(dto.getContact());
        String masked = maskContact(normalizedContact);
        long nowSec = clock.instant().getEpochSecond();

        Optional<AuthChallenge> existingOpt = authRepository.findChallenge(normalizedContact);
        long windowStart = nowSec;
        int requestCount = 1;

        if (existingOpt.isPresent()) {
            AuthChallenge existing = existingOpt.get();
            long elapsed = nowSec - existing.getRateWindowStartEpochSec();
            if (elapsed >= 0 && elapsed < RATE_WINDOW_SECONDS) {
                if (existing.getRateRequestCount() >= MAX_REQUESTS_PER_WINDOW) {
                    LOG.warn("OTP rate limit exceeded for contact={}", masked);
                    throw new TooManyRequestsException("Too many verification requests. Please wait before trying again.");
                }
                windowStart = existing.getRateWindowStartEpochSec();
                requestCount = existing.getRateRequestCount() + 1;
            }
        }

        String otp = generateSixDigitOtp();
        byte[] otpDigest = sha256Bytes(normalizedContact + ":" + otp);
        String otpHash = Base64.getEncoder().encodeToString(otpDigest);

        String role = normalizeRole(dto.getRole());
        String cleanName = sanitizeOptionalName(dto.getName(), role);
        String area = (dto.getArea() != null && !dto.getArea().isBlank()) ? dto.getArea().trim() : "RS Puram, Coimbatore";
        String vehicleType = (dto.getVehicleType() != null && !dto.getVehicleType().isBlank()) ? dto.getVehicleType().trim() : "Car";
        String shelterName = (dto.getShelterName() != null && !dto.getShelterName().isBlank()) ? dto.getShelterName().trim() : cleanName;

        AuthChallenge challenge = new AuthChallenge();
        challenge.setContactKey(normalizedContact);
        challenge.setOtpHash(otpHash);
        challenge.setExpiresAtEpochSec(nowSec + OTP_EXPIRY_SECONDS);
        challenge.setAttempts(0);
        challenge.setRateWindowStartEpochSec(windowStart);
        challenge.setRateRequestCount(requestCount);
        challenge.setRole(role);
        challenge.setName(cleanName);
        challenge.setArea(area);
        challenge.setVehicleType(vehicleType);
        challenge.setShelterName(shelterName);
        challenge.setTtlEpochSec(nowSec + RATE_WINDOW_SECONDS);

        authRepository.saveChallenge(challenge);
        deliveryService.deliverOtp(normalizedContact, otp, OTP_EXPIRY_SECONDS);

        LOG.info("Issued OTP challenge contact={} mode={} attemptCount={}", masked, deliveryMode, requestCount);

        String demoOtp = "demo".equals(deliveryMode) ? otp : null;
        return new RequestOtpResponseDto(true, masked, OTP_EXPIRY_SECONDS, deliveryMode, demoOtp);
    }

    public VerifyOtpResponseDto verifyOtp(VerifyOtpDto dto) {
        if (dto == null) {
            throw new ValidationException("Request body is required.");
        }
        String normalizedContact = normalizeContact(dto.getContact());
        String otpInput = dto.getOtp() != null ? dto.getOtp().trim() : "";
        if (!otpInput.matches("\\d{6}")) {
            throw new UnauthorizedException(GENERIC_AUTH_ERROR);
        }

        String masked = maskContact(normalizedContact);
        long nowSec = clock.instant().getEpochSecond();

        AuthChallenge challenge = authRepository.findChallenge(normalizedContact)
                .orElseThrow(() -> new UnauthorizedException(GENERIC_AUTH_ERROR));

        // Explicit expiry check in application code (never rely on DynamoDB TTL alone)
        if (nowSec > challenge.getExpiresAtEpochSec()) {
            authRepository.deleteChallenge(normalizedContact);
            LOG.warn("Rejected expired OTP challenge for contact={}", masked);
            throw new UnauthorizedException(GENERIC_AUTH_ERROR);
        }

        if (challenge.getAttempts() >= MAX_ATTEMPTS) {
            authRepository.deleteChallenge(normalizedContact);
            LOG.warn("Rejected OTP challenge exceeding max attempts for contact={}", masked);
            throw new UnauthorizedException(GENERIC_AUTH_ERROR);
        }

        byte[] storedDigest;
        try {
            storedDigest = Base64.getDecoder().decode(challenge.getOtpHash());
        } catch (IllegalArgumentException ex) {
            throw new UnauthorizedException(GENERIC_AUTH_ERROR);
        }
        byte[] candidateDigest = sha256Bytes(normalizedContact + ":" + otpInput);

        if (!MessageDigest.isEqual(storedDigest, candidateDigest)) {
            int nextAttempts = challenge.getAttempts() + 1;
            if (nextAttempts >= MAX_ATTEMPTS) {
                authRepository.deleteChallenge(normalizedContact);
            } else {
                authRepository.incrementAttempts(normalizedContact, nextAttempts);
            }
            LOG.warn("Rejected invalid OTP for contact={} attempts={}", masked, nextAttempts);
            throw new UnauthorizedException(GENERIC_AUTH_ERROR);
        }

        // Single-use: delete challenge immediately upon successful verification
        authRepository.deleteChallenge(normalizedContact);

        // Issue unguessable 32-byte SecureRandom opaque Bearer token (stored hashed in DynamoDB)
        byte[] tokenBytes = new byte[SESSION_TOKEN_BYTES];
        secureRandom.nextBytes(tokenBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
        String tokenHash = sha256Hex(rawToken);

        String role = dto.getRole() != null && !dto.getRole().isBlank()
                ? normalizeRole(dto.getRole())
                : normalizeRole(challenge.getRole());
        String name = (dto.getName() != null && !dto.getName().isBlank())
                ? dto.getName().trim()
                : sanitizeOptionalName(challenge.getName(), role);
        String area = (dto.getArea() != null && !dto.getArea().isBlank())
                ? dto.getArea().trim()
                : (challenge.getArea() != null ? challenge.getArea() : "RS Puram, Coimbatore");
        String vehicleType = (dto.getVehicleType() != null && !dto.getVehicleType().isBlank())
                ? dto.getVehicleType().trim()
                : (challenge.getVehicleType() != null ? challenge.getVehicleType() : "Car");
        String shelterName = (dto.getShelterName() != null && !dto.getShelterName().isBlank())
                ? dto.getShelterName().trim()
                : (challenge.getShelterName() != null ? challenge.getShelterName() : name);

        long expiresAtEpochSec = nowSec + SESSION_TTL_SECONDS;
        String userId = "usr-" + sha256Hex(normalizedContact).substring(0, 12);

        AuthSession session = new AuthSession();
        session.setTokenHash(tokenHash);
        session.setUserId(userId);
        session.setRole(role);
        session.setName(name);
        session.setMaskedContact(masked);
        session.setArea(area);
        session.setVehicleType(vehicleType);
        session.setShelterName(shelterName);
        session.setCreatedAtEpochSec(nowSec);
        session.setExpiresAtEpochSec(expiresAtEpochSec);
        session.setTtlEpochSec(expiresAtEpochSec);

        authRepository.saveSession(session);
        auditService.record("AUTH_LOGIN", name, "Signed in via 2-step OTP (" + role + ", " + masked + ")", userId);
        LOG.info("Authenticated session userId={} role={} contact={}", userId, role, masked);

        VerifyOtpResponseDto.AuthUserDto userDto = new VerifyOtpResponseDto.AuthUserDto(
                userId, role, name, masked, area, vehicleType, shelterName
        );
        return new VerifyOtpResponseDto(rawToken, "Bearer", expiresAtEpochSec * 1000L, userDto);
    }

    public AuthSession verifyBearerToken(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.regionMatches(true, 0, "Bearer ", 0, 7)) {
            throw new UnauthorizedException("Missing or invalid authorization token.");
        }
        String rawToken = authorizationHeader.substring(7).trim();
        if (rawToken.length() < 32) {
            throw new UnauthorizedException("Missing or invalid authorization token.");
        }

        String tokenHash = sha256Hex(rawToken);
        AuthSession session = authRepository.findSessionByTokenHash(tokenHash)
                .orElseThrow(() -> new UnauthorizedException("Session expired or invalid."));

        long nowSec = clock.instant().getEpochSecond();
        if (nowSec > session.getExpiresAtEpochSec()) {
            throw new UnauthorizedException("Session expired or invalid.");
        }
        return session;
    }

    private String generateSixDigitOtp() {
        int code = secureRandom.nextInt(1_000_000);
        return String.format("%06d", code);
    }

    public static String normalizeContact(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ValidationException("Phone number or email is required.");
        }
        String trimmed = raw.trim();
        if (trimmed.contains("@")) {
            String lower = trimmed.toLowerCase();
            if (!lower.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) {
                throw new ValidationException("Enter a valid email address.");
            }
            return lower;
        }
        String digitsOnly = trimmed.replaceAll("[\\s\\-()]", "");
        if (!digitsOnly.matches("^\\+?\\d{8,15}$")) {
            throw new ValidationException("Enter a valid phone number or email address.");
        }
        return digitsOnly.startsWith("+") ? digitsOnly : "+91" + digitsOnly;
    }

    public static String maskContact(String contact) {
        if (contact == null || contact.isBlank()) {
            return "***";
        }
        if (contact.contains("@")) {
            int at = contact.indexOf('@');
            String local = contact.substring(0, at);
            String domain = contact.substring(at);
            String prefix = local.length() <= 2 ? local.substring(0, 1) : local.substring(0, 2);
            return prefix + "***" + domain;
        }
        if (contact.length() <= 4) {
            return "****";
        }
        return contact.substring(0, Math.min(3, contact.length() - 4))
                + "*".repeat(Math.max(2, contact.length() - 7))
                + contact.substring(contact.length() - 4);
    }

    private static String normalizeRole(String raw) {
        if (raw == null || raw.isBlank()) {
            return "volunteer";
        }
        String lower = raw.trim().toLowerCase();
        return VALID_ROLES.contains(lower) ? lower : "volunteer";
    }

    private static String sanitizeOptionalName(String raw, String role) {
        if (raw != null && raw.trim().length() >= 2) {
            return raw.trim();
        }
        return switch (role) {
            case "shelter" -> "Partner Shelter";
            case "donor" -> "Donor";
            case "admin" -> "Ops Admin";
            default -> "Volunteer";
        };
    }

    private static byte[] sha256Bytes(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return md.digest(input.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    public static String sha256Hex(String input) {
        byte[] bytes = sha256Bytes(input);
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }
}
