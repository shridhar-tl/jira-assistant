import { type ReactNode, useState } from 'react';

import SafeHtml from '@/display-controls/SafeHtml';

import { parseHTML } from '@utils/helpers';

import type { MeetingView } from './types';

interface MeetingDetailsProps {
    eventDetails: MeetingView;
}

interface DetailRowProps {
    icon: string;
    children: ReactNode;
}

function cutText(text: string, length: number): string {
    if (!text || text.length <= length) return text;
    return `${text.substring(0, length)}...`;
}

function DetailRow({ icon, children }: DetailRowProps) {
    return (
        <div className="flex items-start gap-3">
            <i className={`fa ${icon} fa-fw mt-0.5 text-(--text-tertiary)`} />
            <div className="min-w-0 flex-1">{children}</div>
        </div>
    );
}

export default function MeetingDetails({ eventDetails }: MeetingDetailsProps) {
    const [showAttendees, setShowAttendees] = useState(false);
    const [showFullDesc, setShowFullDesc] = useState(false);

    const { attendees, descrLimit } = eventDetails;
    const descriptionText = eventDetails.description && eventDetails.descriptionFormat === 'html' ? parseHTML(eventDetails.description) : eventDetails.description || '';
    const hasLongDescription = descriptionText.length > descrLimit;
    const responses = attendees
        ? [
              [attendees.yes, 'yes'],
              [attendees.no, 'no'],
              [attendees.tentative, 'maybe'],
              [attendees.awaiting, 'awaiting'],
          ]
              .filter(([count]) => count)
              .map(([count, label]) => `${count} ${label}`)
              .join(', ')
        : '';

    return (
        <div className="event-details flex flex-col gap-3 text-sm text-(--text-primary)">
            <DetailRow icon="fa-clock">
                <div>{eventDetails.date}</div>
                {eventDetails.time && <div className="text-xs text-(--text-tertiary)">{eventDetails.time}</div>}
            </DetailRow>

            {eventDetails.location && <DetailRow icon="fa-map-marker">{eventDetails.location}</DetailRow>}

            {eventDetails.videoCall && (
                <DetailRow icon="fa-video-camera">
                    <a href={eventDetails.videoCall.url} target="_blank" rel="noopener noreferrer" className="break-all">
                        Join meeting: {eventDetails.videoCall.name}
                    </a>
                </DetailRow>
            )}

            {attendees && attendees.total > 0 && (
                <DetailRow icon="fa-users">
                    <div className="flex cursor-pointer items-center gap-2" onClick={() => setShowAttendees(!showAttendees)}>
                        <span>
                            {attendees.total} {attendees.total === 1 ? 'guest' : 'guests'}
                        </span>
                        {responses && <span className="text-xs text-(--text-tertiary)">{responses}</span>}
                        <i className={`fa ${showAttendees ? 'fa-angle-up' : 'fa-angle-down'} ml-auto text-(--text-tertiary)`} />
                    </div>
                    {showAttendees && (
                        <div className="mt-1.5 flex max-h-48 flex-col gap-1 overflow-y-auto">
                            {attendees.list.map((attendee, i) => (
                                <div key={i} className="truncate text-xs">
                                    {attendee.displayName}
                                    {attendee.email && <span className="text-(--text-tertiary)"> {attendee.displayName ? `(${attendee.email})` : attendee.email}</span>}
                                </div>
                            ))}
                        </div>
                    )}
                </DetailRow>
            )}

            {eventDetails.description && (
                <DetailRow icon="fa-align-left">
                    {eventDetails.descriptionFormat === 'html' ? (
                        <SafeHtml className="meeting-description break-words" html={eventDetails.description} maxLength={showFullDesc ? undefined : descrLimit} />
                    ) : (
                        <div className="meeting-description whitespace-pre-wrap break-words">
                            {showFullDesc ? eventDetails.description : cutText(eventDetails.description, descrLimit)}
                        </div>
                    )}
                    {hasLongDescription && (
                        <span className="link mt-1 inline-block cursor-pointer text-xs" onClick={() => setShowFullDesc(!showFullDesc)}>
                            {showFullDesc ? 'Show less' : 'Show all'}
                        </span>
                    )}
                </DetailRow>
            )}
        </div>
    );
}
