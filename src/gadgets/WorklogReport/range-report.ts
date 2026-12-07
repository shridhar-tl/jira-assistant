import moment from 'moment';

import { isSameJiraUser } from '@utils';

import type { JiraUser } from '@types';

import { inject } from '../../services/injector';

import type { WorklogReportState } from './datastore';
import {
    createPendingMerger,
    getPendingIssueKeys,
    loadPendingWorklogs,
    pickGenerationSettings,
    type EpicDetails,
    type GenerationSettings,
    type RangeReportSource,
    type ReportIssue,
    type ReportPeriod,
} from './report-source';
import {
    filterDaysWithoutWorklog,
    generateUserDayWiseData,
    getEpicDetails,
    getUserWiseWorklog,
    getWeekHeader,
} from './userdaywise/utils_group';
import { generateFlatWorklogData, generateIssueDayWiseData, getFieldsToFetch, getProjectKeys, getUniqueUsersFromGroup } from './utils';

export async function loadRangeSource(state: WorklogReportState): Promise<RangeReportSource | undefined> {
    const {
        dateRange: { fromDate, toDate },
    } = state;
    if (!fromDate || !toDate) {
        return;
    }

    const { $session } = inject('SessionService');
    const epicNameField = $session.CurrentUser.epicNameField?.id;
    const settings = pickGenerationSettings(state);
    const period: ReportPeriod = { fromDate: moment(fromDate).startOf('day').toDate(), toDate: moment(toDate).endOf('day').toDate() };

    const [issues, pendingWorklogs] = await Promise.all([
        getIssuesWithWorklogFor(period, settings, epicNameField),
        settings.includePendingWorklogs ? loadPendingWorklogs(period) : [],
    ]);

    const pendingKeys = getPendingIssueKeys(pendingWorklogs, period, issues);
    if (pendingKeys.length) {
        issues.push(...(await getIssuesInScope(pendingKeys, period, settings, epicNameField)));
    }

    if (!issues.length) {
        return;
    }

    const epicDetails = await getEpicDetails(issues, epicNameField);

    return { type: 'range', settings, period, issues, epicDetails, pendingWorklogs };
}

export interface RangeReportData {
    groupReport: any;
    flatWorklogs: any[];
    issueDayWise: any;
}

export function deriveRangeReport(source: RangeReportSource): RangeReportData {
    const {
        $session: {
            CurrentUser: { epicNameField },
        },
    } = inject('SessionService');
    const { settings: state, epicDetails } = source;
    const issues = createPendingMerger(source)(source.issues);
    const fromDate = moment(source.period.fromDate);
    const toDate = moment(source.period.toDate);

    const input = prepareInputForGeneration(issues, fromDate, toDate, state, epicDetails);
    const issueDayWise = getIssueDayWiseData(input, state);

    const { userListMode, userGroups: savedGroups, reportUserGrp } = state;
    const useGroups = userListMode === '2' && reportUserGrp === '1';
    if (!useGroups && reportUserGrp !== '1') {
        const { groupByFunc, getGroupName } = getGroupingFunction(reportUserGrp, epicNameField?.id, epicDetails);

        const flatWorklogs: any[] = [];
        const groupReport: any = issues
            .reduce((groups: any[], issue: any) => {
                const groupKey = groupByFunc(issue);
                let group = groups.find((g) => g.key === groupKey);
                if (!group) {
                    group = { key: groupKey, values: [] };
                    groups.push(group);
                }
                group.values.push(issue);
                return groups;
            }, [])
            .map(({ values }: any) => ({ issues: values, grpName: getGroupName(values) }))
            .sort((a: any, b: any) => a.grpName.localeCompare(b.grpName))
            .reduce(
                (obj: any, { grpName, issues: grpIssues }: any) => {
                    const groupedInput = prepareInputForGeneration(grpIssues, fromDate, toDate, state, epicDetails, obj.dates);
                    if (userListMode === '2') {
                        groupedInput.userwiseLogArr = withSavedUserSettings(groupedInput.userwiseLogArr, savedGroups);
                    }
                    const {
                        flatWorklogs: flatData,
                        groupReport: { dates, groupedData: g },
                    } = formGroupedWorklogs(groupedInput, state, undefined, grpName) as any;

                    obj.dates = dates;

                    if (!(g as any).grandTotal) {
                        return obj;
                    }

                    flatWorklogs.push(...flatData);

                    const [grp] = g;
                    grp.name = grpName;
                    delete grp.isDummy;
                    const { groupedData } = obj;
                    groupedData.push(grp);

                    groupedData.grandTotal = (groupedData.grandTotal || 0) + ((g as any).grandTotal || 0);
                    groupedData.grandTotalCost = (groupedData.grandTotalCost || 0) + ((g as any).grandTotalCost || 0);
                    groupedData.total = sumAndMergeObjectProps(groupedData.total, (g as any).total);
                    groupedData.totalCost = sumAndMergeObjectProps(groupedData.totalCost, (g as any).totalCost);

                    return obj;
                },
                { groupedData: [] as any },
            );

        groupReport.dates = filterDaysWithoutWorklog(state.daysToHide, groupReport.dates);
        groupReport.weeks = getWeekHeader(groupReport.dates);

        return { flatWorklogs, groupReport, issueDayWise };
    } else {
        const result: any = formGroupedWorklogs(input, state, useGroups ? savedGroups : undefined);
        result.issueDayWise = issueDayWise;

        return result;
    }
}

function getGroupingFunction(reportUserGrp: string, epicNameField?: string, epicDetails?: any) {
    if (reportUserGrp === '3') {
        return {
            getGroupName: (issues: any[]) => {
                const { name } = issues[0].fields.issuetype;
                return name;
            },
            groupByFunc: (issue: any) => issue.fields.issuetype.id,
        };
    } else if (reportUserGrp === '4' && epicNameField) {
        return {
            getGroupName: (issues: any[]) => {
                const epic = issues[0].fields[epicNameField];
                const summary = epic && epicDetails?.[epic]?.fields.summary;
                const display = summary ? `${epic} - ${summary}` : epic;

                return display || '<Issues without epic>';
            },
            groupByFunc: (issue: any) => issue.fields[epicNameField],
        };
    } else {
        return {
            getGroupName: (issues: any[]) => {
                const { name, key } = issues[0].fields.project;
                return `${name} (${key})`;
            },
            groupByFunc: (issue: any) => issue.fields.project.key,
        };
    }
}

function sumAndMergeObjectProps(obj1: any, obj2: any) {
    if (!obj1) {
        return obj2;
    } else if (!obj2) {
        return obj1;
    } else {
        const newObj = { ...obj1 };
        Object.keys(obj2).forEach((k) => {
            newObj[k] = (newObj[k] || 0) + (obj2[k] || 0);
        });
        return newObj;
    }
}

function formGroupedWorklogs(input: any, _state: any, userGroups?: any[], grpName?: string) {
    const { userwiseLog, userwiseLogArr, settings } = input;

    if (!userGroups || !userGroups.length) {
        userGroups = [createGroupObjectWithUsers(userwiseLogArr, grpName)];
    }

    const groupReport = generateUserDayWiseData(userwiseLog, userGroups, settings);
    const flatWorklogs = generateFlatWorklogData(userwiseLog, userGroups);

    return { groupReport, flatWorklogs };
}

function prepareInputForGeneration(
    issues: ReportIssue[],
    fromDate: moment.Moment,
    toDate: moment.Moment,
    state: GenerationSettings,
    epicDetails: EpicDetails,
    dates?: any,
) {
    const { userwiseLog, userwiseLogArr } = getUserWiseWorklog(issues, fromDate, toDate, state, epicDetails);

    const settings = {
        fromDate: fromDate.toDate(),
        toDate: toDate.toDate(),
        timeZone: state.timeZone,
        dates,
        daysToHide: !dates ? state.daysToHide : null,
    };

    return { userwiseLog, userwiseLogArr, settings };
}

function getIssueDayWiseData(input: any, state: GenerationSettings) {
    const { userwiseLog, userwiseLogArr, settings } = input;

    const userGroups = [createGroupObjectWithUsers(userwiseLogArr)];
    const groupReport = generateUserDayWiseData(userwiseLog, userGroups, settings);
    const issueDayWise = generateIssueDayWiseData(groupReport, state);

    return issueDayWise;
}

const noGroupName = '';

function isSavedUser(saved: any, user: any): boolean {
    if (saved.accountId || user.accountId) {
        return saved.accountId === user.accountId;
    }
    return !!saved.name && saved.name === user.name;
}

/** Users of a group generated per project, issue type or epic keep the cost and time zone they have in the saved user groups. */
function withSavedUserSettings(users: any[], savedGroups?: any[]) {
    if (!savedGroups?.length) {
        return users;
    }

    return users.map((user) => {
        for (const group of savedGroups) {
            const saved = group.users?.find((u: any) => isSavedUser(u, user));
            if (saved) {
                const userTimeZone = saved.timeZone && saved.timeZone !== 'GRP_TZ' ? saved.timeZone : group.timeZone;
                return { ...user, costPerHour: saved.costPerHour, timeZone: userTimeZone, groupTimeZone: group.timeZone };
            }
        }
        return user;
    });
}
function createGroupObjectWithUsers(users: any[], name?: string) {
    const result = users.reduce(
        (obj, u) => {
            obj.totalHours += u.totalHours || 0;
            obj.totalCost += u.totalCost || 0;
            return obj;
        },
        { totalHours: 0, totalCost: 0 },
    );

    return { isDummy: true, name: name || noGroupName, users, ...result };
}

function getWorklogRangeOptions({ fromDate, toDate }: ReportPeriod) {
    return { worklogStartDate: fromDate, worklogEndDate: toDate };
}

async function getIssuesWithWorklogFor(period: ReportPeriod, state: GenerationSettings, epicNameField?: string): Promise<ReportIssue[]> {
    const svc = inject('JiraService');

    const { fieldsToFetch, additionalJQL } = getFieldsToFetch(state, epicNameField, {
        projects: getProjectKeys(state, true),
        users: getUniqueUsersFromGroup(state, true),
    });

    const userList = getUniqueUsersFromGroup(state);
    const projectKeys = getProjectKeys(state);

    if (userList?.length === 0 || projectKeys?.length === 0) {
        throw Error('Either userlist or project is required for generating worklog report');
    }

    const fromDate = moment(period.fromDate);
    const toDate = moment(period.toDate);
    const authorJQL = userList ? `worklogAuthor in ("${userList.join('","')}")` : '';
    const projectJQL = projectKeys ? `project in ("${projectKeys.join('","')}")` : '';
    const settJQL = authorJQL || projectJQL ? `(${authorJQL}${authorJQL && projectJQL ? ' OR ' : ''}${projectJQL}) AND ` : '';

    const dateJQL = `(worklogDate >= '${fromDate.clone().add(-1, 'days').format('YYYY-MM-DD')}' and worklogDate <= '${toDate.clone().add(1, 'days').format('YYYY-MM-DD')}') `;
    const jql = `${settJQL}${dateJQL}${additionalJQL}`;

    return await svc.$jira.searchTickets(jql, fieldsToFetch, undefined, getWorklogRangeOptions(period));
}

function isCurrentUserScopedToProjects({ userListMode, userGroups }: GenerationSettings): boolean {
    if (userListMode !== '3' && userListMode !== '4') {
        return false;
    }
    const { $session } = inject('SessionService');
    const currentUser: JiraUser = $session.CurrentUser.jiraUser;
    return userListMode === '3' || !userGroups.some((group) => (group.users as JiraUser[] | undefined)?.some((u) => isSameJiraUser(u, currentUser)));
}

function getScopeJql(keys: string[], state: GenerationSettings, additionalJQL = ''): string {
    const projectKeys = isCurrentUserScopedToProjects(state) ? getProjectKeys(state) : undefined;
    const projectJQL = projectKeys ? ` AND project in ("${projectKeys.join('","')}")` : '';
    return `issuekey in ("${keys.join('","')}")${projectJQL}${additionalJQL}`;
}

function getScopeOptions(state: GenerationSettings, epicNameField?: string) {
    return getFieldsToFetch(state, epicNameField, {
        projects: getProjectKeys(state, true),
        users: getUniqueUsersFromGroup(state, true),
    });
}

async function getIssuesInScope(keys: string[], period: ReportPeriod, state: GenerationSettings, epicNameField?: string): Promise<ReportIssue[]> {
    const { $jira } = inject('JiraService');
    const { fieldsToFetch, additionalJQL } = getScopeOptions(state, epicNameField);
    return $jira.searchTickets(getScopeJql(keys, state, additionalJQL), fieldsToFetch, undefined, getWorklogRangeOptions(period));
}

export async function isIssueInRangeScope(key: string, state: GenerationSettings): Promise<boolean> {
    const { additionalJQL } = getScopeOptions(state);
    if (!additionalJQL && !isCurrentUserScopedToProjects(state)) {
        return true;
    }

    const { $jira } = inject('JiraService');
    const issues = await $jira.searchTickets(getScopeJql([key], state, additionalJQL), ['summary'], undefined, { ignoreWarnings: true });
    return issues.length > 0;
}
