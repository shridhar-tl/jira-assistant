import { useRef, useState } from 'react';

import config from '@/customize';
import { useService } from '@/services/injector';

import { Button, OverlayPanel } from '@components';

import { CalendarChecklist, calendarSettingKeys, getSelectedCalendarIds, useCalendarList, type CalendarListState } from '@components/shared';

import type { MeetingSource } from '@types';

interface MeetingCalendarsPickerProps {
    onChange: () => void;
}

interface AccountCalendars {
    source: MeetingSource;
    label: string;
    icon: string;
    list: CalendarListState;
}

type CalendarSelection = Partial<Record<MeetingSource, string[]>>;

export default function MeetingCalendarsPicker({ onChange }: MeetingCalendarsPickerProps) {
    const { $session, $settings } = useService('SessionService', 'SettingsService');
    const user = $session.CurrentUser;
    const triggerRef = useRef<HTMLSpanElement>(null);
    const [draft, setDraft] = useState<CalendarSelection | null>(null);

    const google = useCalendarList('google', config.features.integrations.googleCalendar && !!user.googleIntegration && !!user.hasGoogleCredentials);
    const outlook = useCalendarList('outlook', config.features.integrations.outlookCalendar && !!user.outlookIntegration && !!user.hasOutlookCredentials);

    const allAccounts: AccountCalendars[] = [
        { source: 'google', label: 'Google Calendar', icon: 'fa-brands fa-google text-red-500', list: google },
        { source: 'outlook', label: 'Outlook Calendar', icon: 'fa-brands fa-microsoft text-blue-500', list: outlook },
    ];
    const accounts = allAccounts.filter((a) => a.list.calendars.length > 1);

    if (!accounts.length) {
        return null;
    }

    const open = () =>
        setDraft(Object.fromEntries(accounts.map(({ source, list }) => [source, getSelectedCalendarIds(list.calendars, user[calendarSettingKeys[source]])])));

    const apply = async () => {
        if (!draft) {
            return;
        }
        setDraft(null);

        const changed = accounts.filter(({ source, list }) => {
            const saved = getSelectedCalendarIds(list.calendars, user[calendarSettingKeys[source]]);
            const selected = draft[source] || [];
            return saved.length !== selected.length || saved.some((id) => !selected.includes(id));
        });
        if (!changed.length) {
            return;
        }

        await Promise.all(
            changed.map(({ source }) => {
                const key = calendarSettingKeys[source];
                $session.setUserSetting(key, draft[source]);
                return $settings.saveGeneralSetting($session.userId!, key, draft[source]);
            }),
        );
        onChange();
    };

    return (
        <>
            <span ref={triggerRef} className="inline-flex">
                <Button layout="plain" size="sm" onClick={() => (draft ? apply() : open())} title="Choose calendars to show meetings from">
                    <i className="fa fa-calendar-check" />
                </Button>
            </span>
            <OverlayPanel
                isOpen={!!draft}
                target={triggerRef.current}
                onClose={apply}
                title="Calendars"
                placement="auto"
                width="min(20rem, 94vw)"
                maxHeight="min(28rem, 70vh)"
                ariaLabel="Choose calendars"
            >
                <div className="space-y-4">
                    {accounts.map(({ source, label, icon, list }) => (
                        <section key={source}>
                            <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-(--text-secondary)">
                                <span className={icon} />
                                {label}
                            </div>
                            <CalendarChecklist
                                calendars={list.calendars}
                                selected={draft?.[source] || []}
                                onChange={(selected) => setDraft((prev) => ({ ...prev, [source]: selected }))}
                            />
                        </section>
                    ))}
                </div>
            </OverlayPanel>
        </>
    );
}
