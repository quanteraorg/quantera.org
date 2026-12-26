package com.quantera;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.Month;
import java.time.ZonedDateTime;
import java.time.temporal.TemporalAdjusters;

/** When the US stock market trades: weekends, the exchanges' yearly holidays and the 1 p.m. early closes, worked out from their rules. */
final class MarketCalendar {
    private MarketCalendar() {}

    static final LocalTime OPEN = LocalTime.of(9, 30), CLOSE = LocalTime.of(16, 0), EARLY = LocalTime.of(13, 0);

    /** A fixed-date holiday on a Sunday is taken on Monday, and one on a Saturday on Friday. */
    private static LocalDate observed(LocalDate d) {
        return d.getDayOfWeek() == DayOfWeek.SUNDAY ? d.plusDays(1) : d.getDayOfWeek() == DayOfWeek.SATURDAY ? d.minusDays(1) : d;
    }

    /** Good Friday, from the date of Easter (the anonymous Gregorian algorithm). */
    static LocalDate goodFriday(int y) {
        int a = y % 19, b = y / 100, c = y % 100, d = b / 4, e = b % 4, f = (b + 8) / 25, g = (b - f + 1) / 3, h = (19 * a + b - d - g + 15) % 30;
        int i = c / 4, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = (a + 11 * h + 22 * l) / 451, n = h + l - 7 * m + 114;
        return LocalDate.of(y, n / 31, n % 31 + 1).minusDays(2);
    }

    static boolean holiday(LocalDate d) {
        int y = d.getYear();
        // New Year's Day on a Saturday isn't moved to Friday: 31 December stays a trading day
        LocalDate ny = LocalDate.of(y, 1, 1);
        if (d.equals(ny.getDayOfWeek() == DayOfWeek.SUNDAY ? ny.plusDays(1) : ny)) return true;
        return switch (d.getMonth()) {
            case JANUARY -> d.equals(d.with(TemporalAdjusters.dayOfWeekInMonth(3, DayOfWeek.MONDAY)));
            case FEBRUARY -> d.equals(d.with(TemporalAdjusters.dayOfWeekInMonth(3, DayOfWeek.MONDAY)));
            case MARCH, APRIL -> d.equals(goodFriday(y));
            case MAY -> d.equals(d.with(TemporalAdjusters.lastInMonth(DayOfWeek.MONDAY)));
            case JUNE -> y >= 2022 && d.equals(observed(LocalDate.of(y, 6, 19)));
            case JULY -> d.equals(observed(LocalDate.of(y, 7, 4)));
            case SEPTEMBER -> d.equals(d.with(TemporalAdjusters.firstInMonth(DayOfWeek.MONDAY)));
            case NOVEMBER -> d.equals(d.with(TemporalAdjusters.dayOfWeekInMonth(4, DayOfWeek.THURSDAY)));
            case DECEMBER -> d.equals(observed(LocalDate.of(y, 12, 25)));
            default -> false;
        };
    }

    static boolean tradingDay(LocalDate d) { return d.getDayOfWeek().getValue() <= 5 && !holiday(d); }

    /** 1 p.m. on the day after Thanksgiving, on 24 December and on 3 July, when those are trading days. */
    static LocalTime closeOn(LocalDate d) {
        boolean early = d.getMonth() == Month.NOVEMBER && d.minusDays(1).equals(d.with(TemporalAdjusters.dayOfWeekInMonth(4, DayOfWeek.THURSDAY)))
                || d.getMonth() == Month.DECEMBER && d.getDayOfMonth() == 24 || d.getMonth() == Month.JULY && d.getDayOfMonth() == 3;
        return early ? EARLY : CLOSE;
    }

    /** Open now, counting five minutes either side so prices are fresh at the bell and final after it. */
    static boolean open(ZonedDateTime ny) {
        LocalDate d = ny.toLocalDate();
        LocalTime t = ny.toLocalTime();
        return tradingDay(d) && !t.isBefore(OPEN.minusMinutes(5)) && !t.isAfter(closeOn(d).plusMinutes(5));
    }

    /** The latest trading day that has opened: the day the prices on screen belong to. */
    static LocalDate session(ZonedDateTime ny) {
        LocalDate d = ny.toLocalDate();
        if (ny.toLocalTime().isBefore(OPEN.minusMinutes(5))) d = d.minusDays(1);
        while (!tradingDay(d)) d = d.minusDays(1);
        return d;
    }
}
