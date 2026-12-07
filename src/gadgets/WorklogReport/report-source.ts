import type { AgileSprint } from '@components/shared/sprint-selector';

import { isSameJiraUser } from '@utils';

import type { JiraUser, Worklog } from '@types';

import { inject } from '../../services/injector';
import { getTotalSecs } from '../../services/utils-service';

import type { WorklogReportState } from './datastore';

export interface ReportWorklog {
    id: string;
    author: JiraUser;
    started: string | Date;
    created: string | Date;
    updated?: string | Date;
    timeSpentSeconds: number;
    comment?: string;
    isPending?: boolean;
}

export interface ReportIssueFields {
    worklog?: { worklogs?: ReportWorklog[]; total?: number };
    [field: string]: unknown;
}

export interface ReportIssue {
    id?: string;
    key: string;
    fields: ReportIssueFields;
}

export type EpicDetails = Record<string, ReportIssue>;

export interface ReportPeriod {
    fromDate: Date;
    toDate: Date;
}

export interface IssueSet {
    issues: ReportIssue[];
    epicDetails: EpicDetails;
}

export interface SprintSource extends IssueSet {
    sprint: AgileSprint;
    period: ReportPeriod;
}

export interface SprintBoardSource {
    boardId: string;
    sprints: SprintSource[];
}

const generationSettingKeys = [
    'userListMode',
    'userGroups',
    'projects',
    'reportUserGrp',
    'daysToHide',
    'timeZone',
    'splitWorklogDays',
    'fields',
    'jql',
    'logFilterType',
    'filterThrsType',
    'filterDays',
    'filterDate',
    'wlDateSelection',
    'includePendingWorklogs',
] as const;

export type GenerationSettings = Pick<WorklogReportState, (typeof generationSettingKeys)[number]>;

interface ReportSourceBase {
    settings: GenerationSettings;
    pendingWorklogs: Worklog[];
}

export interface RangeReportSource extends ReportSourceBase, IssueSet {
    type: 'range';
    period: ReportPeriod;
}

export interface SprintReportSource extends ReportSourceBase {
    type: 'sprint';
    boards: SprintBoardSource[];
}

export type ReportSource = RangeReportSource | SprintReportSource;

export interface PendingSummary {
    count: number;
    totalSecs: number;
}

export function pickGenerationSettings(state: WorklogReportState): GenerationSettings {
    return Object.fromEntries(generationSettingKeys.map((key) => [key, state[key]])) as GenerationSettings;
}

export function isInPeriod(date: Date, { fromDate, toDate }: ReportPeriod): boolean {
    const time = date.getTime();
    return time >= fromDate.getTime() && time <= toDate.getTime();
}

export function hasIssue(issues: ReportIssue[], key: string): boolean {
    const upperKey = key.toUpperCase();
    return issues.some((issue) => issue.key.toUpperCase() === upperKey);
}

export function mergeIssue(issues: ReportIssue[], issue: ReportIssue): ReportIssue[] {
    const upperKey = issue.key.toUpperCase();
    const index = issues.findIndex((i) => i.key.toUpperCase() === upperKey);
    if (index === -1) {
        return [...issues, issue];
    }
    const result = [...issues];
    result[index] = issue;
    return result;
}

export function getPendingIssueKeys(pendingWorklogs: Worklog[], period: ReportPeriod, issues: ReportIssue[]): string[] {
    const keys = pendingWorklogs.filter((w) => isInPeriod(new Date(w.dateStarted), period)).map((w) => w.ticketNo.toUpperCase());
    return Array.from(new Set(keys)).filter((key) => !hasIssue(issues, key));
}

export async function loadPendingWorklogs(period: ReportPeriod): Promise<Worklog[]> {
    const { $storage, $session } = inject('StorageService', 'SessionService');
    const worklogs = await $storage.getPendingWorklogByUserId($session.userId!);
    // Worklogs with worklogId are modified copies of worklogs already in Jira, which Jira reports with its own values
    return worklogs.filter((w) => !w.worklogId && isInPeriod(new Date(w.dateStarted), period));
}

function getCurrentUserAsAuthor(issueSets: ReportIssue[][], userGroups: WorklogReportState['userGroups']): JiraUser {
    const { $session } = inject('SessionService');
    const currentUser: JiraUser = $session.CurrentUser.jiraUser;

    for (const issues of issueSets) {
        for (const issue of issues) {
            const author = issue.fields.worklog?.worklogs?.find((w) => !w.isPending && isSameJiraUser(w.author, currentUser))?.author;
            if (author) {
                return author;
            }
        }
    }

    for (const group of userGroups || []) {
        const user = (group.users as JiraUser[] | undefined)?.find((u) => isSameJiraUser(u, currentUser));
        if (user) {
            return user;
        }
    }

    return currentUser;
}

function toReportWorklog(worklog: Worklog, author: JiraUser): ReportWorklog {
    const lastModified = worklog._ts ? new Date(worklog._ts) : worklog.dateStarted;
    return {
        id: `pending-${worklog.id}`,
        author,
        started: worklog.dateStarted,
        created: lastModified,
        updated: lastModified,
        timeSpentSeconds: getTotalSecs(worklog.overrideTimeSpent || worklog.timeSpent),
        comment: worklog.description,
        isPending: true,
    };
}

export function createPendingMerger(source: ReportSource): (issues: ReportIssue[]) => ReportIssue[] {
    const { pendingWorklogs, settings } = source;
    if (!settings.includePendingWorklogs || !pendingWorklogs.length) {
        return (issues) => issues;
    }

    const issueSets = source.type === 'range' ? [source.issues] : source.boards.flatMap((b) => b.sprints.map((s) => s.issues));
    const author = getCurrentUserAsAuthor(issueSets, settings.userGroups);

    const pendingByKey = pendingWorklogs.reduce<Record<string, ReportWorklog[]>>((result, worklog) => {
        const key = worklog.ticketNo.toUpperCase();
        (result[key] ||= []).push(toReportWorklog(worklog, author));
        return result;
    }, {});

    return (issues) =>
        issues.map((issue) => {
            const pending = pendingByKey[issue.key.toUpperCase()];
            if (!pending) {
                return issue;
            }
            const worklogs = [...(issue.fields.worklog?.worklogs || []), ...pending];
            return { ...issue, fields: { ...issue.fields, worklog: { ...issue.fields.worklog, worklogs, total: worklogs.length } } };
        });
}

export function getPendingSummary(worklogs: { worklogId?: string; isPending?: boolean; timeSpent?: number }[]): PendingSummary | undefined {
    const counted = new Set<string>();
    let totalSecs = 0;

    worklogs.forEach(({ worklogId, isPending, timeSpent }) => {
        if (isPending && worklogId && !counted.has(worklogId)) {
            counted.add(worklogId);
            totalSecs += timeSpent || 0;
        }
    });

    return counted.size ? { count: counted.size, totalSecs } : undefined;
}
