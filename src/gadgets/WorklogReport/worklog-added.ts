import type { Worklog } from '@types';

import { inject } from '../../services/injector';

import { isIssueInRangeScope } from './range-report';
import {
    hasIssue,
    isInPeriod,
    mergeIssue,
    type EpicDetails,
    type IssueSet,
    type ReportIssue,
    type ReportPeriod,
    type ReportSource,
} from './report-source';
import { isIssueInSprint } from './sprint-report';
import { getEpicDetails } from './userdaywise/utils_group';
import { getFieldsToFetch } from './utils';

type IssueSetId = number | 'range';

interface IssueTarget extends IssueSet {
    id: IssueSetId;
    period: ReportPeriod;
}

export interface WorklogChanges {
    pendingWorklog?: Worklog;
    issue?: ReportIssue;
    epicDetails: EpicDetails;
    issueSetIds: IssueSetId[];
}

function getTargets(source: ReportSource, started: Date): IssueTarget[] {
    if (source.type === 'range') {
        const { period, issues, epicDetails } = source;
        return isInPeriod(started, period) ? [{ id: 'range', period, issues, epicDetails }] : [];
    }

    return source.boards.flatMap(({ sprints }) =>
        sprints
            .filter(({ period }) => isInPeriod(started, period))
            .map(({ sprint, period, issues, epicDetails }) => ({ id: sprint.id, period, issues, epicDetails })),
    );
}

function isInScope(source: ReportSource, target: IssueTarget, key: string): Promise<boolean> {
    if (hasIssue(target.issues, key)) {
        return Promise.resolve(true);
    }
    return target.id === 'range' ? isIssueInRangeScope(key, source.settings) : isIssueInSprint(target.id, key, source.settings);
}

async function loadIssue(key: string, source: ReportSource, targets: IssueTarget[]): Promise<{ issue: ReportIssue; epicDetails: EpicDetails }> {
    const { $jira, $session } = inject('JiraService', 'SessionService');
    const epicNameField = $session.CurrentUser.epicNameField?.id;
    const { fieldsToFetch } = getFieldsToFetch(source.settings, epicNameField);

    const fromDate = new Date(Math.min(...targets.map((t) => t.period.fromDate.getTime())));
    const toDate = new Date(Math.max(...targets.map((t) => t.period.toDate.getTime())));

    const issue = await $jira.getIssue<ReportIssue>(key, fieldsToFetch, { searchFormat: true });
    await $jira.validateForWorklogs([issue], fromDate, toDate);

    const epicKey = epicNameField ? issue.fields[epicNameField] : undefined;
    const hasEpic = typeof epicKey !== 'string' || targets.every((t) => t.epicDetails[epicKey]);
    const epicDetails = (!hasEpic && (await getEpicDetails([issue], epicNameField))) || {};

    return { issue, epicDetails };
}

export async function loadWorklogChanges(source: ReportSource, worklog: Worklog): Promise<WorklogChanges> {
    const isPending = !worklog.isUploaded && !worklog.worklogId;
    const key = worklog.ticketNo.toUpperCase();
    const targets = getTargets(source, new Date(worklog.dateStarted));

    const scoped = await Promise.all(targets.map((target) => isInScope(source, target, key)));
    const toUpdate = targets.filter((target, index) => scoped[index] && (!isPending || !hasIssue(target.issues, key)));

    const changes: WorklogChanges = { pendingWorklog: isPending ? worklog : undefined, epicDetails: {}, issueSetIds: toUpdate.map((t) => t.id) };

    if (toUpdate.length) {
        Object.assign(changes, await loadIssue(key, source, toUpdate));
    }

    return changes;
}

export function applyWorklogChanges(source: ReportSource, { pendingWorklog, issue, epicDetails, issueSetIds }: WorklogChanges): ReportSource {
    const pendingWorklogs = pendingWorklog ? [...source.pendingWorklogs.filter((w) => w.id !== pendingWorklog.id), pendingWorklog] : source.pendingWorklogs;

    const update = <T extends IssueSet>(set: T, id: IssueSetId): T =>
        issue && issueSetIds.includes(id) ? { ...set, issues: mergeIssue(set.issues, issue), epicDetails: { ...set.epicDetails, ...epicDetails } } : set;

    if (source.type === 'range') {
        return update({ ...source, pendingWorklogs }, 'range');
    }

    return {
        ...source,
        pendingWorklogs,
        boards: source.boards.map((board) => ({ ...board, sprints: board.sprints.map((sprint) => update(sprint, sprint.sprint.id)) })),
    };
}
