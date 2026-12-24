import { parseISO } from 'date-fns';
import moment from 'moment-timezone';

import { EventCategory } from '@/constants';

import type { CalendarInfo, CalendarLeaveEvent, CalendarShowAs, Meeting, MeetingCalendarEntry, MeetingDateTime } from '@types';

import type AnalyticsService from './analytics-service';
import type MessageService from './message-service';

// https://docs.microsoft.com/en-us/graph/api/resources/calendar?view=graph-rest-1.0
// https://docs.microsoft.com/en-us/azure/active-directory/develop/v2-oauth2-auth-code-flow

const apiBasePath = 'https://graph.microsoft.com/v1.0/me/';
const calendarViewUrl = `${apiBasePath}calendars/{0}/calendarView`;
const calendarListUrl = `${apiBasePath}calendars?$select=id,name,color,hexColor,isDefaultCalendar&$top=200`;
const maxLeaveEventPages = 5;
const leaveEventsUrl = `${apiBasePath}calendars/{0}/calendarView?startDateTime={1}&endDateTime={2}&$top=500&$select=id,subject,start,end,isAllDay,showAs,categories,attendees,organizer`;

interface GraphCalendar {
    id: string;
    name: string;
    color?: string;
    hexColor?: string;
    isDefaultCalendar?: boolean;
}

// Colors Outlook shows for the preset calendar colors, used when a calendar has no custom hexColor
const graphCalendarColors: Record<string, string> = {
    lightBlue: '#5fa0e8',
    lightGreen: '#5fbe7d',
    lightOrange: '#f3a055',
    lightGray: '#a0a0a0',
    lightYellow: '#e9c440',
    lightTeal: '#4fc1c1',
    lightPink: '#ec87b8',
    lightBrown: '#bf9a72',
    lightRed: '#ee6c6c',
};

interface GraphPerson {
    emailAddress?: { name?: string; address?: string };
}

interface GraphLeaveEvent {
    id: string;
    subject?: string;
    start?: MeetingDateTime;
    end?: MeetingDateTime;
    isAllDay?: boolean;
    showAs?: string;
    categories?: string[];
    attendees?: GraphPerson[];
    organizer?: GraphPerson;
}

const graphShowAsMap: Record<string, CalendarShowAs> = { oof: 'oof', busy: 'busy', tentative: 'tentative', free: 'free', workingElsewhere: 'busy' };

function toCalendarPerson(person?: GraphPerson) {
    return { email: person?.emailAddress?.address, name: person?.emailAddress?.name };
}
//const calendarListUrl = `${apiBasePath}calendars`;
//const eventsListUrl = `${apiBasePath}calendar/events?$top=200&$expand=&$filter=&$orderby=&$select=`;
//const groupEventsListUrl = `${apiBasePath}/calendarGroup/calendars/{0}/events`;

type ScheduledMeeting = Meeting & Required<Pick<Meeting, 'start' | 'end'>>;

function isScheduled(meeting: Meeting): meeting is ScheduledMeeting {
    return !!meeting.start?.dateTime && !!meeting.end?.dateTime;
}

// Graph returns dateTime as wall clock time of timeZone (UTC by default) without offset
// All-day events start and end at midnight of their own dates, whatever the time zone Graph reports them in
function parseGraphDateTime({ dateTime, timeZone }: MeetingDateTime, allDay?: boolean): Date {
    if (allDay) return parseISO(dateTime.substring(0, 10));
    return timeZone ? moment.tz(dateTime, timeZone).toDate() : new Date(dateTime);
}

export default class OutlookCalendarBase {
    protected $analytics: AnalyticsService;
    protected $message: MessageService;
    private calendarList?: Promise<CalendarInfo[]>;

    constructor($analytics: AnalyticsService, $message: MessageService) {
        this.$analytics = $analytics;
        this.$message = $message;
    }

    async getEvents(startDate?: Date, endDate?: Date, calendarIds?: string[]): Promise<MeetingCalendarEntry[]> {
        if (!startDate) {
            startDate = moment().startOf('month').add(-1, 'days').toDate();
        }

        if (!endDate) {
            endDate = moment().endOf('month').add(1, 'days').toDate();
        }

        const query = `?startDateTime=${encodeURIComponent(startDate.toISOString())}&endDateTime=${encodeURIComponent(endDate.toISOString())}&top=100`;

        const fetchCalendarEvents = async (calendar: CalendarInfo): Promise<MeetingCalendarEntry[]> => {
            // https://docs.microsoft.com/en-us/graph/api/resources/event?view=graph-rest-1.0
            const result = await this.fetchEvents(calendarViewUrl.replace('{0}', encodeURIComponent(calendar.id)) + query);

            return (result.value as Meeting[]).filter(isScheduled).map((e): MeetingCalendarEntry => {
                const start = parseGraphDateTime(e.start, e.isAllDay);
                const end = parseGraphDateTime(e.end, e.isAllDay);

                const sourceObject: Meeting = {
                    ...e,
                    start: { dateTime: start.toISOString() },
                    end: { dateTime: end.toISOString() },
                    source: 'outlook',
                };

                return {
                    id: e.id,
                    start,
                    end,
                    title: e.subject,
                    url: e.onlineMeetingUrl,
                    entryType: 2,
                    sourceObject,
                    source: 'outlook',
                    editable: false,
                    allDay: !!e.isAllDay,
                    color: calendar.color,
                };
            });
        };

        try {
            const calendars = (await this.getCalendars()).filter((c) => (calendarIds ? calendarIds.includes(c.id) : c.isDefault));
            const events = (await Promise.all(calendars.map(fetchCalendarEvents))).flat();
            this.$analytics.trackEvent('Outlook - fetched data', EventCategory.DataFetch);

            return events;
        } catch (error: any) {
            this.$analytics.trackEvent(`Authentication error :-${error?.status || ''}`, EventCategory.DataFetch);
            if (error && error.status === 401) {
                this.$message.warning('Authenticated session with the Outlook Calendar has expired. You will have to reauthenticate.');
            } else {
                this.$message.error('Unknown error occured while trying to fetch the calendar data.');
            }
            return [];
        }
    }

    async getCalendarList(): Promise<CalendarInfo[]> {
        const request = this.fetchEvents(calendarListUrl).then((result: { value?: GraphCalendar[] }) =>
            (result?.value || []).map(({ id, name, color, hexColor, isDefaultCalendar }) => ({
                id,
                name,
                color: hexColor || (color && graphCalendarColors[color]) || undefined,
                isDefault: !!isDefaultCalendar,
            })),
        );
        this.calendarList = request;
        request.catch(() => {
            if (this.calendarList === request) {
                this.calendarList = undefined;
            }
        });
        return request;
    }

    private getCalendars(): Promise<CalendarInfo[]> {
        return this.calendarList || this.getCalendarList();
    }

    /**
     * Events of the chosen calendar with the details needed to recognise leave (show as, categories and people).
     * With `silent`, the user is never notified or asked to sign in, and any failure is thrown.
     */
    async getLeaveEvents(calendarId: string, startDate: Date, endDate: Date, silent?: boolean): Promise<CalendarLeaveEvent[]> {
        const url = leaveEventsUrl
            .replace('{0}', encodeURIComponent(calendarId))
            .replace('{1}', encodeURIComponent(startDate.toISOString()))
            .replace('{2}', encodeURIComponent(endDate.toISOString()));
        const events: GraphLeaveEvent[] = [];
        let nextUrl: string | undefined = url;
        for (let page = 0; nextUrl && page < maxLeaveEventPages; page++) {
            const result: { value?: GraphLeaveEvent[]; '@odata.nextLink'?: string } = await this.fetchEvents(nextUrl, silent);
            if (silent && !Array.isArray(result?.value)) {
                throw new Error('Unexpected response from Outlook');
            }
            events.push(...(result?.value || []));
            nextUrl = result?.['@odata.nextLink'];
        }

        return events
            .filter((e) => e.start?.dateTime && e.end?.dateTime)
            .map((e) => {
                const attendees = (e.attendees || []).map(toCalendarPerson).filter((p) => p.email || p.name);
                return {
                    id: e.id,
                    title: e.subject || '',
                    start: parseGraphDateTime(e.start!, e.isAllDay),
                    end: parseGraphDateTime(e.end!, e.isAllDay),
                    allDay: !!e.isAllDay,
                    showAs: graphShowAsMap[e.showAs || ''] || null,
                    categories: e.categories || [],
                    people: attendees.length ? attendees : [toCalendarPerson(e.organizer)],
                };
            });
    }

    protected async fetchEvents(_eventsUrl: string, _silent?: boolean): Promise<any> {
        throw new Error('fetchEvents must be implemented by subclass');
    }
}
