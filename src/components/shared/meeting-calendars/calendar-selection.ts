import type { CalendarInfo, MeetingSource, SessionUser } from '@types';

export const calendarSettingKeys = {
    google: 'googleCalendars',
    outlook: 'outlookCalendars',
} as const satisfies Record<MeetingSource, keyof SessionUser>;

/** Calendars chosen by the user, or the account's default calendar until the user chooses any. */
export function getSelectedCalendarIds(calendars: CalendarInfo[], saved?: string[]): string[] {
    return saved ?? calendars.filter((c) => c.isDefault).map((c) => c.id);
}
