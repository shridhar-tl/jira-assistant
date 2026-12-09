import moment from 'moment';

import { pickSelectedSprints, type AgileSprint, type SprintSelectionMap } from '@components/shared/sprint-selector';

import { inject } from '../../services/injector';

import type { WorklogReportState } from './datastore';
import {
    createPendingMerger,
    getPendingIssueKeys,
    loadPendingWorklogs,
    pickGenerationSettings,
    type GenerationSettings,
    type IssueSet,
    type ReportIssue,
    type ReportPeriod,
    type SprintBoardSource,
    type SprintReportSource,
    type SprintSource,
} from './report-source';
import { generateUserDayWiseData, getEpicDetails, getUserWiseWorklog } from './userdaywise/utils_group';
import { generateFlatWorklogData, getFieldsToFetch } from './utils';

interface ReportSprint extends AgileSprint {
    settings?: ReportPeriod;
}

function getUserName(user: any, includeEmail?: boolean): string {
    if (!user) return '';
    const name = user.name || user.emailAddress || user.displayName || '';
    return includeEmail && user.emailAddress ? user.emailAddress : name;
}

export async function loadSprintSource(state: WorklogReportState): Promise<SprintReportSource | undefined> {
    const { selSprints: sel, sprintStartRounding, sprintEndRounding } = state;

    const selBoards = Object.keys(sel).filter((bid) => sel[bid]?.selected);
    if (!selBoards.length) {
        return;
    }

    const { $jira } = inject('JiraService');
    const settings = pickGenerationSettings(state);

    const allSprints = (await $jira.getRapidSprintList(selBoards, true)) as Record<string, AgileSprint[]>;

    const boards: SprintBoardSource[] = selBoards.map((boardId) => ({
        boardId,
        sprints: getSprintsSelected(boardId, sel, allSprints).map((sprint) => ({
            sprint,
            period: getSprintPeriod(sprint, sprintStartRounding, sprintEndRounding),
            issues: [],
            epicDetails: {},
        })),
    }));

    const pendingWorklogs = settings.includePendingWorklogs ? await loadPendingWorklogs(getOverallPeriod(boards)) : [];

    for (const board of boards) {
        for (const sprintSource of board.sprints) {
            const { issues, epicDetails } = await pullIssuesFromSprint(sprintSource, settings, pendingWorklogs);
            sprintSource.issues = issues;
            sprintSource.epicDetails = epicDetails;
        }
    }

    return { type: 'sprint', settings, boards, pendingWorklogs };
}

function getSprintPeriod(sprint: AgileSprint, sprintStartRounding: string, sprintEndRounding: string): ReportPeriod {
    const { startDate, endDate, completeDate = endDate, previousSprintEnd, nextSprintStart } = sprint;
    const fromDate = moment(startDate),
        toDate = moment(sprintEndRounding === '5' ? endDate : completeDate);

    const settings = { fromDate: fromDate.toDate(), toDate: toDate.toDate() };

    if (sprintStartRounding === '2') {
        settings.fromDate = fromDate.startOf('day').toDate();
    } else if (sprintStartRounding === '3') {
        settings.fromDate = fromDate.startOf('day').add(1, 'days').toDate();
    } else if (sprintStartRounding === '4' && previousSprintEnd && previousSprintEnd instanceof Date) {
        settings.fromDate = moment(new Date(previousSprintEnd)).add(1, 'seconds').toDate();
    }

    if (sprintEndRounding === '2') {
        settings.toDate = toDate.endOf('day').toDate();
    } else if (sprintEndRounding === '3') {
        settings.toDate = toDate.endOf('day').add(-1, 'days').toDate();
    } else if (sprintEndRounding === '4' && nextSprintStart && nextSprintStart instanceof Date) {
        settings.toDate = moment(new Date(nextSprintStart)).add(-1, 'seconds').toDate();
    }

    return settings;
}

function getOverallPeriod(boards: SprintBoardSource[]): ReportPeriod {
    const periods = boards.flatMap((b) => b.sprints.map((s) => s.period));
    return {
        fromDate: new Date(Math.min(...periods.map((p) => p.fromDate.getTime()))),
        toDate: new Date(Math.max(...periods.map((p) => p.toDate.getTime()))),
    };
}

export function deriveSprintReport(source: SprintReportSource): Partial<WorklogReportState> {
    const { settings: curState } = source;
    const { daysToHide, timeZone } = curState;
    const mergePending = createPendingMerger(source);
    const newState: Record<string, any> = {};

    for (const { boardId, sprints } of source.boards) {
        const sprintsList: ReportSprint[] = sprints.map(({ sprint }) => ({ ...sprint }));
        newState[`sprintsList_${boardId}`] = sprintsList;

        const totalUsersList: any[] = [];
        const usersIndex: any = {};
        const flatWorklogs_board: any[] = [];
        newState[`flatWorklogs_${boardId}`] = flatWorklogs_board;

        sprints.forEach(({ issues, epicDetails, period }, index) => {
            const sprint = sprintsList[index];
            const issuesList = mergePending(issues);
            if (!issuesList.length) {
                newState[`groupReport_${sprint.id}`] = null;
                return;
            }

            const settings = { ...period, timeZone, daysToHide };

            const { userwiseLog, userwiseLogArr } = getUserWiseWorklog(issuesList, moment(settings.fromDate), moment(settings.toDate), curState, epicDetails);

            const { groupReport, flatWorklogs } = generateSprintGroupReport(sprint, userwiseLog, settings, curState);
            flatWorklogs_board.push(...flatWorklogs);

            newState[`groupReport_${sprint.id}`] = groupReport;

            userwiseLogArr.forEach((u: any) => {
                const name = getUserName(u, true);
                if (!usersIndex[name]) {
                    totalUsersList.push(u);
                    usersIndex[name] = true;
                }
            });

            sprint.settings = period;
        });

        newState[`userGroup_${boardId}`] = totalUsersList.length ? formUserGroupToDisplay(sprintsList, newState, totalUsersList, curState) : null;
    }

    return newState;
}

function getCollectiveSprints(sprintsList: ReportSprint[], newState: any) {
    return sprintsList
        .filter((s) => newState[`groupReport_${s.id}`] !== null)
        .map((s) => {
            const { id, name } = s;
            const { dates } = newState[`groupReport_${id}`];
            return { id, name: getSprintName(name, s.settings), days: dates.length };
        });
}

function formUserGroupToDisplay(sprintsList: ReportSprint[], newState: any, totalUsersList: any[], { userListMode, userGroups }: GenerationSettings) {
    const sprints = getCollectiveSprints(sprintsList, newState);

    function mapGroup(name: string, totalUsers: any[], groupIndex: number) {
        const { grandTotalHours, grandTotalCost, users, usersMap } = getCollectiveUsers(totalUsers, sprints, newState, groupIndex);

        return { name, users, usersMap, grandTotalHours, grandTotalCost, sprints };
    }

    if (userListMode === '2') {
        return userGroups.map((grp: any, index: number) => mapGroup(grp.name, grp.users, index));
    } else {
        return [mapGroup('Sprint', totalUsersList, 0)];
    }
}

function getCollectiveUsers(totalUsersList: any[], sprints: any[], newState: any, groupIndex: number) {
    let grandTotalHours = 0,
        grandTotalCost = 0;
    const users = [...totalUsersList]
        .sort((a, b) => a.displayName.localeCompare(b.displayName))
        .map((u) => {
            const allTickets: any[] = [],
                ticketsMap: any = {};
            const user: any = {
                ...u,
                tickets: allTickets,
                allSprintTotalCost: 0,
                allSprintTotalHours: 0,
            };
            const name = getUserName(user);

            for (const sprint of sprints) {
                const groupReport = newState[`groupReport_${sprint.id}`];
                if (!groupReport) {
                    continue;
                }

                const sprintData = groupReport.groupedData[groupIndex];
                const { tickets, grandTotal, grandTotalCost, isCurrentUser } = sprintData?.usersMap[name] || { tickets: [] };

                if (isCurrentUser) {
                    user.isCurrentUser = true;
                }

                if (grandTotal) {
                    user.allSprintTotalHours += grandTotal;
                }
                if (grandTotalCost) {
                    user.allSprintTotalCost += grandTotalCost;
                }

                for (const ticket of tickets) {
                    const { ticketNo } = ticket;
                    const exstTicket = ticketsMap[ticketNo];

                    if (exstTicket) {
                        exstTicket.allSprintTotalHours += ticket.totalHours || 0;
                        exstTicket.allSprintTotalCost += ticket.totalCost || 0;
                        continue;
                    }

                    const collectiveTicket = { ...ticket, allSprintTotalHours: ticket.totalHours || 0, allSprintTotalCost: ticket.totalCost || 0 };
                    allTickets.push(collectiveTicket);
                    ticketsMap[ticketNo] = collectiveTicket;
                }
            }

            grandTotalHours += user.allSprintTotalHours;
            grandTotalCost += user.allSprintTotalCost;

            return user;
        });

    return {
        grandTotalHours,
        grandTotalCost,
        users,
        usersMap: users.reduce((obj: any, u: any) => {
            obj[getUserName(u)] = u;
            return obj;
        }, {}),
    };
}

function getSprintsSelected(boardId: string, boards: SprintSelectionMap, allSprints: Record<string, AgileSprint[]>) {
    return pickSelectedSprints(boards[boardId], allSprints[boardId]);
}

function getSprintIssuesRequest(state: GenerationSettings, { fromDate, toDate }: ReportPeriod, keys?: string[]) {
    const { $session } = inject('SessionService');
    const { fieldsToFetch } = getFieldsToFetch(state, $session.CurrentUser.epicNameField?.id);
    const keysJql = keys ? `issuekey in ("${keys.join('","')}")` : '';
    const userJql = state.jql?.trim();
    const jql = [keysJql, userJql && (keysJql ? `(${userJql})` : userJql)].filter(Boolean).join(' AND ');

    return { maxResults: 1000, fields: fieldsToFetch, worklogStartDate: fromDate, worklogEndDate: toDate, ...(jql ? { jql } : {}) };
}

async function pullIssuesFromSprint({ sprint, period }: SprintSource, state: GenerationSettings, pendingWorklogs: SprintReportSource['pendingWorklogs']): Promise<IssueSet> {
    const { $jira, $session } = inject('JiraService', 'SessionService');

    const issues: ReportIssue[] = await $jira.getSprintIssues(sprint.id, getSprintIssuesRequest(state, period));

    const pendingKeys = getPendingIssueKeys(pendingWorklogs, period, issues);
    if (pendingKeys.length) {
        issues.push(...(await $jira.getSprintIssues(sprint.id, getSprintIssuesRequest(state, period, pendingKeys))));
    }

    const epicDetails = issues.length > 0 ? await getEpicDetails(issues, $session.CurrentUser.epicNameField?.id) : {};

    return { issues, epicDetails };
}

export async function isIssueInSprint(sprintId: number, key: string, state: GenerationSettings): Promise<boolean> {
    const { $jira } = inject('JiraService');
    const { jql } = getSprintIssuesRequest(state, { fromDate: new Date(), toDate: new Date() }, [key]);
    const issues: ReportIssue[] = await $jira.getSprintIssues(sprintId, { maxResults: 1, fields: ['summary'], jql });
    return issues.length > 0;
}

function generateSprintGroupReport(sprint: ReportSprint, data: any, settings: any, state: GenerationSettings) {
    const { userListMode, userGroups } = state;
    const groups = userListMode === '2' && userGroups?.length ? userGroups : generateGroupForSprint(sprint, data, settings);

    const groupReport = generateUserDayWiseData(data, groups, settings);
    const flatWorklogs = generateFlatWorklogData(data, groups, sprint.name);

    return { groupReport, flatWorklogs };
}

function generateGroupForSprint(sprint: ReportSprint, data: any, settings: any) {
    return [
        {
            name: getSprintName(sprint.name, settings),
            users: Object.keys(data).map((k) => data[k]),
        },
    ];
}

function getSprintName(name: string, settings?: ReportPeriod) {
    if (!settings?.fromDate) {
        return name;
    }

    const { fromDate, toDate } = settings;
    const { $userutils } = inject('UserUtilsService');
    return `${name} (${$userutils.formatDateTime(fromDate)} - ${$userutils.formatDateTime(toDate)})`;
}
