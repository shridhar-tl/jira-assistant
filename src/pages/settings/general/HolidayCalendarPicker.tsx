import { useEffect, useState } from 'react';

import { useService } from '@/services/injector';

import { Dropdown } from '@components';

import type { CalendarListState } from '@components/shared';

import type { CalendarInfo, HolidayCalendar, MeetingSource } from '@types';

interface HolidayCalendarPickerProps {
    googleConnected: boolean;
    outlookConnected: boolean;
    google: CalendarListState;
    outlook: CalendarListState;
    value?: HolidayCalendar;
    onChange: (value?: HolidayCalendar) => void;
}

interface LoadResult {
    key: string;
    loaded: boolean;
    count: number;
}

const noCalendar = 'none';
const sourceNames: Record<MeetingSource, string> = { google: 'Google', outlook: 'Outlook' };

const toKey = ({ source, calendarId }: HolidayCalendar) => `${source}|${calendarId}`;

function toHolidayCalendar(key: string): HolidayCalendar | undefined {
    const separator = key.indexOf('|');
    return separator < 0 ? undefined : { source: key.substring(0, separator) as MeetingSource, calendarId: key.substring(separator + 1) };
}

function toOptions(source: MeetingSource, calendars: CalendarInfo[]) {
    return calendars.map(({ id, name }) => ({ value: toKey({ source, calendarId: id }), label: `${name} (${sourceNames[source]})` }));
}

function getStatusText(result: LoadResult | null): string {
    if (!result) {
        return 'Loading holidays...';
    }
    if (result.loaded) {
        return result.count ? `${result.count} ${result.count === 1 ? 'holiday' : 'holidays'} found` : 'No all-day events found in this calendar';
    }
    return result.count
        ? 'Unable to load this calendar now. The holidays loaded earlier are used.'
        : 'Unable to load this calendar now. Only your working days are used until it can be loaded.';
}

export default function HolidayCalendarPicker({ googleConnected, outlookConnected, google, outlook, value, onChange }: HolidayCalendarPickerProps) {
    const { $holiday } = useService('HolidayService');
    const [result, setResult] = useState<LoadResult | null>(null);

    const isConnected = value?.source === 'google' ? googleConnected : outlookConnected;
    const selectedKey = value && isConnected ? toKey(value) : noCalendar;

    useEffect(() => {
        if (selectedKey === noCalendar) {
            return;
        }
        let active = true;
        $holiday.refresh().then((loaded) => active && setResult({ key: selectedKey, loaded, count: $holiday.getHolidays().length }));
        return () => {
            active = false;
        };
    }, [selectedKey, $holiday]);

    if (!googleConnected && !outlookConnected) {
        return null;
    }

    const options = [
        { value: noCalendar, label: 'None (use working days only)' },
        ...toOptions('outlook', outlook.calendars),
        ...toOptions('google', google.calendars),
    ];
    if (!options.some((o) => o.value === selectedKey)) {
        options.push({ value: selectedKey, label: 'Previously selected calendar' });
    }

    return (
        <div className="border border-(--border-primary) rounded-lg p-4">
            <h4 className="text-base font-semibold text-(--text-primary) mb-1">Holiday Calendar</h4>
            <p className="text-xs text-(--text-secondary) mb-3">
                Every all-day event of the selected calendar is treated as a holiday in reports, so choose a calendar that contains only holidays
            </p>
            <Dropdown
                className="w-full sm:w-80"
                value={selectedKey}
                options={options}
                loading={google.loading || outlook.loading}
                onChange={(e) => onChange(toHolidayCalendar(e.value))}
            />
            {selectedKey !== noCalendar && (
                <p className="text-xs text-(--text-secondary) mt-2" role="status">
                    {getStatusText(result?.key === selectedKey ? result : null)}
                </p>
            )}
        </div>
    );
}
