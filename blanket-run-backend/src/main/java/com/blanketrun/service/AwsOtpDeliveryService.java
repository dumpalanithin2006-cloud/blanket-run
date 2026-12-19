package com.blanketrun.service;

import com.blanketrun.exception.ValidationException;
import com.blanketrun.util.AppConfig;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.ses.SesClient;
import software.amazon.awssdk.services.ses.model.Body;
import software.amazon.awssdk.services.ses.model.Content;
import software.amazon.awssdk.services.ses.model.Destination;
import software.amazon.awssdk.services.ses.model.Message;
import software.amazon.awssdk.services.ses.model.SendEmailRequest;
import software.amazon.awssdk.services.sns.SnsClient;
import software.amazon.awssdk.services.sns.model.MessageAttributeValue;
import software.amazon.awssdk.services.sns.model.PublishRequest;

import java.util.Map;

public class AwsOtpDeliveryService implements OtpDeliveryService {
    private static final Logger LOG = LogManager.getLogger(AwsOtpDeliveryService.class);

    private final String deliveryMode;
    private final String fromEmail;
    private final Region region;

    public AwsOtpDeliveryService() {
        this(AppConfig.getOtpDeliveryMode(), AppConfig.getOtpFromEmail(), Region.of(AppConfig.getAwsRegion()));
    }

    public AwsOtpDeliveryService(String deliveryMode, String fromEmail, Region region) {
        this.deliveryMode = deliveryMode != null ? deliveryMode : "demo";
        this.fromEmail = fromEmail != null ? fromEmail.trim() : "";
        this.region = region;
    }

    @Override
    public void deliverOtp(String contact, String otp, int expiresInSeconds) {
        if (!"sns_ses".equalsIgnoreCase(deliveryMode)) {
            // Demo mode returns demoOtp in the API response for the hackathon UI auto-fill pill.
            return;
        }

        int mins = Math.max(1, expiresInSeconds / 60);
        if (contact.contains("@")) {
            if (fromEmail.isBlank()) {
                throw new ValidationException("OTP_FROM_EMAIL must be configured for SES email delivery.");
            }
            try (SesClient ses = SesClient.builder()
                    .region(region)
                    .httpClientBuilder(UrlConnectionHttpClient.builder())
                    .build()) {
                String textBody = "Your Blanket Run verification code is " + otp
                        + ". It expires in " + mins + " minutes. Never share this code.";
                ses.sendEmail(SendEmailRequest.builder()
                        .source(fromEmail)
                        .destination(Destination.builder().toAddresses(contact).build())
                        .message(Message.builder()
                                .subject(Content.builder().data("Blanket Run Verification Code").charset("UTF-8").build())
                                .body(Body.builder()
                                        .text(Content.builder().data(textBody).charset("UTF-8").build())
                                        .build())
                                .build())
                        .build());
                LOG.info("Dispatched OTP email via SES to {}", AuthService.maskContact(contact));
            }
        } else {
            try (SnsClient sns = SnsClient.builder()
                    .region(region)
                    .httpClientBuilder(UrlConnectionHttpClient.builder())
                    .build()) {
                String smsBody = "Blanket Run code: " + otp + " (valid " + mins + "m).";
                sns.publish(PublishRequest.builder()
                        .phoneNumber(contact)
                        .message(smsBody)
                        .messageAttributes(Map.of(
                                "AWS.SNS.SMS.SMSType",
                                MessageAttributeValue.builder().dataType("String").stringValue("Transactional").build()
                        ))
                        .build());
                LOG.info("Dispatched OTP SMS via SNS to {}", AuthService.maskContact(contact));
            }
        }
    }
}
