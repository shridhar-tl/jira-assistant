import { CalendarChecklist, getSelectedCalendarIds, useCalendarList } from '@components/shared';

import type { MeetingSource } from '@types';

interface IntegratedCalendarsProps {
    source: MeetingSource;
    enabled: boolean;
    saved?: string[];
    onChange: (selected: string[]) => void;
}

export default function IntegratedCalendars({ source, enabled, saved, onChange }: IntegratedCalendarsProps) {
    const { calendars, loading, failed } = useCalendarList(source, enabled);

    if (loading || (!failed && calendars.length < 2)) {
        return null;
    }

    return (
        <div className="pt-4">
            <div className="text-xs font-medium text-(--text-secondary) mb-1">Calendars</div>
            {failed ? (
                <p className="text-xs text-(--color-warning)">
                    <i className="fa fa-exclamation-triangle me-1" />
                    Unable to load the calendars of this account.
                </p>
            ) : (
                <>
                    <p className="text-xs text-(--text-secondary) mb-3">Meetings are shown only from the selected calendars</p>
                    <CalendarChecklist calendars={calendars} selected={getSelectedCalendarIds(calendars, saved)} onChange={onChange} />
                </>
            )}
        </div>
    );
}
