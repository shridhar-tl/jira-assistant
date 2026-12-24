import { addMonths, eachDayOfInterval, endOfDay, format, isValid, max, min, parseISO, startOfDay, subMilliseconds, subMonths } from 'date-fns';

import type { CalendarLeaveEvent, HolidayCalendar } from '@types';

import type CacheService from './cache-service';
import { inject } from './injector';
import type SessionService from './session-service';

interface CachedHolidays {
    calendar: string;
    fetchedAt: number;
    dates: string[];
}

const pastMonths = 12;
const futureMonths = 6;
const refreshInterval = 24 * 60 * 60 * 1000;
const retryInterval = 30 * 60 * 1000;
const dateKeyFormat = 'yyyy-MM-dd';
const dateKeyPattern = /^\d{4}-\d{2}-\d{2}$/;

function getHolidayKeys(events: CalendarLeaveEvent[], from: Date, to: Date): string[] {
    const keys = new Set<string>();
    for (const event of events) {
        if (!event.allDay) {
            continue;
        }
        const start = max([event.start, from]);
        const end = min([max([event.start, subMilliseconds(event.end, 1)]), to]);
        if (isValid(start) && isValid(end) && start <= end) {
            eachDayOfInterval({ start, end }).forEach((day) => keys.add(format(day, dateKeyFormat)));
        }
    }
    return [...keys].sort();
}

/**
 * Holidays of the calendar chosen by the user. Nothing here throws: without a usable calendar or cache there are
 * just no holidays, so callers fall back to the working days alone.
 */
export default class HolidayService {
    static dependencies = ['SessionService', 'CacheService'];

    private $session: SessionService;
    private $cache: CacheService;
    private calendarKey = '';
    private nextRefresh = 0;
    private holidayKeys = new Set<string>();
    private holidays: Date[] = [];

    constructor($session: SessionService, $cache: CacheService) {
        this.$session = $session;
        this.$cache = $cache;
    }

    isCalendarHoliday = (date: Date): boolean => {
        try {
            this.ensureLoaded();
            return this.holidayKeys.size > 0 && this.holidayKeys.has(format(date, dateKeyFormat));
        } catch (err) {
            console.warn('Unable to check the holiday calendar', err);
            return false;
        }
    };

    /** Known holidays. Refreshes them in the background when they are outdated. */
    getHolidays = (): Date[] => {
        try {
            this.ensureLoaded();
            return this.holidays;
        } catch (err) {
            console.warn('Unable to get the holidays', err);
            return [];
        }
    };

    /** Loads the holidays from the calendar. Gives false when it fails, in which case the last known holidays are kept. */
    refresh = async (): Promise<boolean> => {
        try {
            const calendar = this.selectCalendar();
            if (!calendar) {
                return false;
            }

            const { calendarKey } = this;
            this.nextRefresh = Date.now() + retryInterval;

            const today = new Date();
            const from = startOfDay(subMonths(today, pastMonths));
            const to = endOfDay(addMonths(today, futureMonths));
            const events = await this.fetchEvents(calendar, from, to);
            if (!Array.isArray(events)) {
                throw new Error('Unexpected list of calendar events');
            }
            const dates = getHolidayKeys(events, from, to);

            if (calendarKey === this.calendarKey) {
                this.setHolidays(dates);
                this.nextRefresh = Date.now() + refreshInterval;
                this.writeCache({ calendar: calendarKey, fetchedAt: Date.now(), dates });
            }
            return true;
        } catch (err) {
            console.warn('Unable to load the holidays from the calendar', err);
            return false;
        }
    };

    private ensureLoaded(): void {
        if (this.selectCalendar() && Date.now() >= this.nextRefresh) {
            void this.refresh();
        }
    }

    /** Switches to the cached holidays when the user or the chosen calendar has changed. */
    private selectCalendar(): HolidayCalendar | null {
        const calendar = this.getCalendar();
        const calendarKey = calendar ? `${this.$session.userId}|${calendar.source}|${calendar.calendarId}` : '';
        if (calendarKey !== this.calendarKey) {
            this.calendarKey = calendarKey;
            const cached = calendar ? this.readCache() : null;
            this.setHolidays(cached?.dates || []);
            this.nextRefresh = cached ? cached.fetchedAt + refreshInterval : 0;
        }
        return calendar;
    }

    private getCalendar(): HolidayCalendar | null {
        const { holidayCalendar, googleIntegration, hasGoogleCredentials, outlookIntegration, hasOutlookCredentials } = this.$session.CurrentUser;
        if (!holidayCalendar?.calendarId || typeof holidayCalendar.calendarId !== 'string') {
            return null;
        }
        const isConnected =
            (holidayCalendar.source === 'google' && googleIntegration && hasGoogleCredentials) ||
            (holidayCalendar.source === 'outlook' && outlookIntegration && hasOutlookCredentials);
        return isConnected ? holidayCalendar : null;
    }

    private fetchEvents({ source, calendarId }: HolidayCalendar, from: Date, to: Date): Promise<CalendarLeaveEvent[]> {
        // Resolved only when needed, as the calendar services should not be created before the user is authenticated
        if (source === 'google') {
            const { $calendar } = inject('CalendarService');
            return $calendar.getLeaveEvents(calendarId, from, to, true);
        }
        const { $outlook } = inject('OutlookService');
        return $outlook.getLeaveEvents(calendarId, from, to, true);
    }

    private setHolidays(dates: string[]): void {
        this.holidayKeys = new Set(dates);
        this.holidays = dates.map((date) => parseISO(date));
    }

    private get cacheKey(): string {
        return `jaHolidays_${this.$session.userId}`;
    }

    private readCache(): CachedHolidays | null {
        try {
            const cached = this.$cache.get(this.cacheKey) as Partial<CachedHolidays> | null | undefined;
            if (cached?.calendar !== this.calendarKey || !Array.isArray(cached.dates)) {
                return null;
            }
            const dates = cached.dates.filter((d) => typeof d === 'string' && dateKeyPattern.test(d) && isValid(parseISO(d)));
            const { fetchedAt } = cached;
            const isTrusted = dates.length === cached.dates.length && typeof fetchedAt === 'number' && fetchedAt <= Date.now();
            return { calendar: this.calendarKey, dates, fetchedAt: isTrusted ? fetchedAt : 0 };
        } catch (err) {
            console.warn('Ignoring the unreadable holiday cache', err);
            return null;
        }
    }

    private writeCache(value: CachedHolidays): void {
        try {
            this.$cache.set(this.cacheKey, value);
        } catch (err) {
            console.warn('Unable to cache the holidays', err);
        }
    }
}
