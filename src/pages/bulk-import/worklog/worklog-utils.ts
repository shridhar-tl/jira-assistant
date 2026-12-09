import { inject } from '@services';

import { importDateOrders, type ImportDateOrder } from '@utils';

interface ImportWorklogSettings {
    dateOrder: ImportDateOrder;
}

const pageSettingsKey = 'importWorklog';

export function getSavedDateOrder(): ImportDateOrder {
    const { $session } = inject('SessionService');
    const stored = ($session.pageSettings?.[pageSettingsKey] as Partial<ImportWorklogSettings> | undefined)?.dateOrder;
    return stored && importDateOrders.includes(stored) ? stored : 'auto';
}

export function saveDateOrder(dateOrder: ImportDateOrder): Promise<void> {
    const { $config } = inject('ConfigService');
    const settings: ImportWorklogSettings = { dateOrder };
    return $config.saveSettings(pageSettingsKey, settings);
}

export const wlStatusWillImport = 'Will Import';
export const wlStatusInvalid = 'Invalid';
export const wlStatusError = 'Error';
export const wlStatusExcluded = 'Excluded';

const fieldTicketNo = 'ticketNo';
const fieldStartDate = 'startDate';
const fieldTimeSpent = 'timespent';
const fieldComment = 'comment';

export const fieldMapping: Record<string, string> = {
    ticketno: fieldTicketNo,
    ticket: fieldTicketNo,
    issuekey: fieldTicketNo,
    issue: fieldTicketNo,
    key: fieldTicketNo,
    id: fieldTicketNo,
    startdate: fieldStartDate,
    started: fieldStartDate,
    logdate: fieldStartDate,
    loggeddate: fieldStartDate,
    worklogdate: fieldStartDate,
    date: fieldStartDate,
    timespent: fieldTimeSpent,
    timespentseconds: fieldTimeSpent,
    seconds: fieldTimeSpent,
    hoursspent: fieldTimeSpent,
    time: fieldTimeSpent,
    spent: fieldTimeSpent,
    comment: fieldComment,
    comments: fieldComment,
    description: fieldComment,
    details: fieldComment,
};
