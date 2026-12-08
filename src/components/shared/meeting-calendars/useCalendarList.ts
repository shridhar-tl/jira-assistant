import { useEffect, useState } from 'react';

import { useService } from '@/services/injector';

import type { CalendarInfo, MeetingSource } from '@types';

interface CalendarListResult {
    source: MeetingSource;
    calendars: CalendarInfo[];
    failed: boolean;
}

export interface CalendarListState {
    calendars: CalendarInfo[];
    loading: boolean;
    failed: boolean;
}

const byDefaultFirst = (a: CalendarInfo, b: CalendarInfo) => Number(!!b.isDefault) - Number(!!a.isDefault);

export default function useCalendarList(source: MeetingSource, enabled: boolean): CalendarListState {
    const { $calendar, $outlook } = useService('CalendarService', 'OutlookService');
    const [result, setResult] = useState<CalendarListResult | null>(null);

    useEffect(() => {
        if (!enabled) {
            return;
        }

        let active = true;
        (source === 'google' ? $calendar : $outlook).getCalendarList().then(
            (calendars) => active && setResult({ source, calendars: [...calendars].sort(byDefaultFirst), failed: false }),
            () => active && setResult({ source, calendars: [], failed: true }),
        );

        return () => {
            active = false;
        };
    }, [source, enabled, $calendar, $outlook]);

    const loaded = enabled && result?.source === source ? result : null;
    return { calendars: loaded?.calendars || [], failed: !!loaded?.failed, loading: enabled && !loaded };
}
