import { useCallback, useState } from 'react';

import { isSameDay } from 'date-fns';

import { useService } from '@/services/injector';

import type { Meeting } from '@types';

import type { MeetingView } from '../types';

type MeetingAttendee = NonNullable<Meeting['attendees']>[number];

function getVideoCall(url?: string): MeetingView['videoCall'] {
    return url ? { url, name: url.substring(url.lastIndexOf('/') + 1) } : undefined;
}

export function useMeetingDetails() {
    const [showMeetingDetails, setShowMeetingDetails] = useState(false);
    const [currentMeetingItem, setCurrentMeetingItem] = useState<MeetingView | null>(null);
    const { $userutils } = useService('UserUtilsService');

    const showMeetingDetailsPopup = useCallback(
        (meeting: Meeting) => {
            const isGoogle = meeting.source === 'google';
            const allDay = meeting.isAllDay;
            const start = meeting.start ? new Date(meeting.start.dateTime) : new Date();
            const endTime = meeting.end ? new Date(meeting.end.dateTime) : start;
            // All-day events end at the next midnight
            const end = allDay && endTime > start ? new Date(endTime.getTime() - 1) : endTime;
            const sameDay = isSameDay(start, end);
            const formatDateTime = (value: Date) => `${$userutils.formatDate(value)} ${$userutils.formatTime(value)}`;
            const { date, time } = allDay
                ? { date: sameDay ? $userutils.formatDate(start) : `${$userutils.formatDate(start)} - ${$userutils.formatDate(end)}`, time: 'All day' }
                : sameDay
                  ? { date: $userutils.formatDate(start), time: `${$userutils.formatTime(start)} - ${$userutils.formatTime(end)}` }
                  : { date: `${formatDateTime(start)} - ${formatDateTime(end)}`, time: undefined };
            const response = (a: MeetingAttendee) => (isGoogle ? a.responseStatus : a.status?.response);
            const countOf = (status: string) => meeting.attendees?.filter((a) => response(a) === status).length ?? 0;

            setCurrentMeetingItem({
                summary: (isGoogle ? meeting.summary : meeting.subject) || '',
                htmlLink: isGoogle ? meeting.htmlLink : meeting.webLink,
                location: typeof meeting.location === 'string' ? meeting.location : meeting.location?.displayName,
                description: isGoogle ? meeting.description : meeting.bodyPreview,
                descriptionFormat: isGoogle ? 'html' : 'text',
                descrLimit: 350,
                date,
                time,
                attendees: meeting.attendees && {
                    total: meeting.attendees.length,
                    yes: countOf('accepted'),
                    no: isGoogle ? countOf('declined') : countOf('declined') + countOf('notAccepted'),
                    awaiting: isGoogle ? countOf('needsAction') : countOf('notResponded') + countOf('none'),
                    tentative: isGoogle ? countOf('tentative') : countOf('tentativelyAccepted'),
                    list: meeting.attendees.map((a) => ({
                        email: isGoogle ? a.email : a.emailAddress?.address,
                        displayName: isGoogle ? a.displayName : a.emailAddress?.name,
                    })),
                },
                videoCall: getVideoCall(isGoogle ? meeting.hangoutLink : meeting.onlineMeetingUrl),
            });
            setShowMeetingDetails(true);
        },
        [$userutils],
    );

    const hideMeetingDetails = useCallback(() => {
        setShowMeetingDetails(false);
    }, []);

    return {
        showMeetingDetails,
        currentMeetingItem,
        showMeetingDetailsPopup,
        hideMeetingDetails,
    };
}
