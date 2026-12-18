package com.blanketrun.util;

import java.time.Clock;

public final class ClockProvider {
    private static final Clock SYSTEM_UTC_CLOCK = Clock.systemUTC();

    private ClockProvider() {
    }

    public static Clock systemUtc() {
        return SYSTEM_UTC_CLOCK;
    }
}
