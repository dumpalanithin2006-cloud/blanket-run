package com.blanketrun.service;

import com.blanketrun.dto.RequestOtpDto;
import com.blanketrun.dto.RequestOtpResponseDto;
import com.blanketrun.dto.VerifyOtpDto;
import com.blanketrun.dto.VerifyOtpResponseDto;
import com.blanketrun.exception.TooManyRequestsException;
import com.blanketrun.exception.UnauthorizedException;
import com.blanketrun.integration.MutableClock;
import com.blanketrun.model.AuthChallenge;
import com.blanketrun.model.AuthSession;
import com.blanketrun.repository.AuthRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {
    @Mock
    private AuthRepository authRepository;

    @Mock
    private OtpDeliveryService deliveryService;

    @Mock
    private AuditService auditService;

    private MutableClock clock;
    private Map<String, AuthChallenge> challengeStore;
    private Map<String, AuthSession> sessionStore;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(Instant.ofEpochSecond(1_700_000_000L));
        challengeStore = new HashMap<>();
        sessionStore = new HashMap<>();

        lenient().when(authRepository.findChallenge(anyString()))
                .thenAnswer(inv -> Optional.ofNullable(challengeStore.get(inv.getArgument(0))));
        lenient().doAnswer(inv -> {
            AuthChallenge c = inv.getArgument(0);
            challengeStore.put(c.getContactKey(), c);
            return null;
        }).when(authRepository).saveChallenge(any(AuthChallenge.class));
        lenient().doAnswer(inv -> {
            String key = inv.getArgument(0);
            int nextAttempts = inv.getArgument(1);
            AuthChallenge c = challengeStore.get(key);
            if (c != null) {
                c.setAttempts(nextAttempts);
            }
            return null;
        }).when(authRepository).incrementAttempts(anyString(), anyInt());
        lenient().doAnswer(inv -> {
            challengeStore.remove((String) inv.getArgument(0));
            return null;
        }).when(authRepository).deleteChallenge(anyString());
        lenient().doAnswer(inv -> {
            AuthSession s = inv.getArgument(0);
            sessionStore.put(s.getTokenHash(), s);
            return null;
        }).when(authRepository).saveSession(any(AuthSession.class));
        lenient().when(authRepository.findSessionByTokenHash(anyString()))
                .thenAnswer(inv -> Optional.ofNullable(sessionStore.get(inv.getArgument(0))));

        authService = new AuthService(authRepository, deliveryService, auditService, clock, "demo");
    }

    @Test
    void validLogin_issuesUnguessableBearerToken_deletesChallenge_andMasksContact() {
        RequestOtpDto req = new RequestOtpDto();
        req.setContact("+91 98422 11041");
        req.setRole("volunteer");
        req.setName("Ravi");

        RequestOtpResponseDto otpRes = authService.requestOtp(req);
        assertThat(otpRes.isChallengeSent()).isTrue();
        assertThat(otpRes.getMaskedContact()).contains("1041").doesNotContain("98422");
        assertThat(otpRes.getDemoOtp()).matches("\\d{6}");
        assertThat(otpRes.getExpiresInSeconds()).isEqualTo(300);

        VerifyOtpDto verifyDto = new VerifyOtpDto();
        verifyDto.setContact("+91 98422 11041");
        verifyDto.setOtp(otpRes.getDemoOtp());

        VerifyOtpResponseDto loginRes = authService.verifyOtp(verifyDto);
        assertThat(loginRes.getTokenType()).isEqualTo("Bearer");
        assertThat(loginRes.getToken()).hasSizeGreaterThanOrEqualTo(43); // 32 bytes base64url
        assertThat(loginRes.getUser().getRole()).isEqualTo("volunteer");
        assertThat(loginRes.getUser().getName()).isEqualTo("Ravi");
        assertThat(challengeStore).isEmpty(); // single-use deleted

        // Stored session token is hashed, never raw
        assertThat(sessionStore).doesNotContainKey(loginRes.getToken());
        assertThat(sessionStore).containsKey(AuthService.sha256Hex(loginRes.getToken()));

        // Bearer validation succeeds
        AuthSession verified = authService.verifyBearerToken("Bearer " + loginRes.getToken());
        assertThat(verified.getUserId()).isEqualTo(loginRes.getUser().getUserId());
    }

    @Test
    void wrongOtp_failsWithGenericMessageAndIncrementsAttempts() {
        RequestOtpDto req = new RequestOtpDto();
        req.setContact("ravi@example.com");
        RequestOtpResponseDto otpRes = authService.requestOtp(req);

        String wrongOtp = "000000".equals(otpRes.getDemoOtp()) ? "111111" : "000000";
        VerifyOtpDto verifyDto = new VerifyOtpDto();
        verifyDto.setContact("ravi@example.com");
        verifyDto.setOtp(wrongOtp);

        assertThatThrownBy(() -> authService.verifyOtp(verifyDto))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessage("Invalid or expired verification code.");

        assertThat(challengeStore.get("ravi@example.com").getAttempts()).isEqualTo(1);
    }

    @Test
    void expiredOtp_rejectedEvenIfStillInDynamoDb() {
        RequestOtpDto req = new RequestOtpDto();
        req.setContact("arjun@example.com");
        RequestOtpResponseDto otpRes = authService.requestOtp(req);

        // Advance past 300s expiry without DynamoDB TTL deleting the row
        clock.advanceSeconds(301);

        VerifyOtpDto verifyDto = new VerifyOtpDto();
        verifyDto.setContact("arjun@example.com");
        verifyDto.setOtp(otpRes.getDemoOtp());

        assertThatThrownBy(() -> authService.verifyOtp(verifyDto))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessage("Invalid or expired verification code.");
    }

    @Test
    void tooManyAttempts_locksChallengeAfterFiveFailures() {
        RequestOtpDto req = new RequestOtpDto();
        req.setContact("+91 98422 22089");
        RequestOtpResponseDto otpRes = authService.requestOtp(req);
        String wrongOtp = "000000".equals(otpRes.getDemoOtp()) ? "111111" : "000000";

        for (int i = 0; i < 5; i++) {
            VerifyOtpDto bad = new VerifyOtpDto();
            bad.setContact("+91 98422 22089");
            bad.setOtp(wrongOtp);
            assertThatThrownBy(() -> authService.verifyOtp(bad))
                    .isInstanceOf(UnauthorizedException.class)
                    .hasMessage("Invalid or expired verification code.");
        }

        // Even the real OTP must fail now because the challenge was locked/deleted
        VerifyOtpDto good = new VerifyOtpDto();
        good.setContact("+91 98422 22089");
        good.setOtp(otpRes.getDemoOtp());
        assertThatThrownBy(() -> authService.verifyOtp(good))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessage("Invalid or expired verification code.");
    }

    @Test
    void reuseOfUsedOtp_isRejected() {
        RequestOtpDto req = new RequestOtpDto();
        req.setContact("divya@example.com");
        RequestOtpResponseDto otpRes = authService.requestOtp(req);

        VerifyOtpDto verifyDto = new VerifyOtpDto();
        verifyDto.setContact("divya@example.com");
        verifyDto.setOtp(otpRes.getDemoOtp());

        authService.verifyOtp(verifyDto);

        // Second attempt with the exact same OTP must fail
        assertThatThrownBy(() -> authService.verifyOtp(verifyDto))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessage("Invalid or expired verification code.");
    }

    @Test
    void rateLimiting_allowsThreeRequestsPerTenMinutesAndRejectsFourthWith429() {
        RequestOtpDto req = new RequestOtpDto();
        req.setContact("+91 98422 33112");

        authService.requestOtp(req);
        authService.requestOtp(req);
        authService.requestOtp(req);

        assertThatThrownBy(() -> authService.requestOtp(req))
                .isInstanceOf(TooManyRequestsException.class)
                .extracting("statusCode")
                .isEqualTo(429);

        // Advancing past 10 minutes resets the window
        clock.advanceSeconds(601);
        RequestOtpResponseDto afterCooldown = authService.requestOtp(req);
        assertThat(afterCooldown.isChallengeSent()).isTrue();
    }

    @Test
    void snsSesMode_omitsDemoOtpFromResponse() {
        AuthService sesService = new AuthService(authRepository, deliveryService, auditService, clock, "sns_ses");
        RequestOtpDto req = new RequestOtpDto();
        req.setContact("shelter@example.org");

        RequestOtpResponseDto res = sesService.requestOtp(req);
        assertThat(res.getDeliveryMode()).isEqualTo("sns_ses");
        assertThat(res.getDemoOtp()).isNull();

        ArgumentCaptor<String> otpCap = ArgumentCaptor.forClass(String.class);
        verify(deliveryService).deliverOtp(anyString(), otpCap.capture(), anyInt());
        assertThat(otpCap.getValue()).matches("\\d{6}");
    }

    @Test
    void bearerTokenVerification_rejectsExpiredAndInvalidTokens() {
        RequestOtpDto req = new RequestOtpDto();
        req.setContact("admin@example.org");
        RequestOtpResponseDto otpRes = authService.requestOtp(req);

        VerifyOtpDto verifyDto = new VerifyOtpDto();
        verifyDto.setContact("admin@example.org");
        verifyDto.setOtp(otpRes.getDemoOtp());
        VerifyOtpResponseDto loginRes = authService.verifyOtp(verifyDto);

        assertThatThrownBy(() -> authService.verifyBearerToken("Bearer invalid-short"))
                .isInstanceOf(UnauthorizedException.class);
        assertThatThrownBy(() -> authService.verifyBearerToken(null))
                .isInstanceOf(UnauthorizedException.class);

        // Advance past 24h session expiry
        clock.advanceSeconds(86_401);
        assertThatThrownBy(() -> authService.verifyBearerToken("Bearer " + loginRes.getToken()))
                .isInstanceOf(UnauthorizedException.class);
    }
}
