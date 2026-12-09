import { useMemo } from 'react';

import { endOfMonth, isToday, startOfMonth } from 'date-fns';

import type { TableColumnLayout } from '@components/shared';
import type { AgileBoard, SprintSelectionMap } from '@components/shared/sprint-selector';
import { create, createStoreContext, type SetStateFunction } from '@components/store';

import { inject } from '../../services';

import { deriveReport } from './derive-report';
import type { PendingSummary, ReportSource } from './report-source';

const initialData = {
    userListMode: '2', // 1=all logged users, 2=users from group, 3= from project, 4=from user and project
    timeframeType: '2', // 1=Sprint wise, 2=daterange wise
    userGroups: [] as any[], // user groups for date range
    reportUserGrp: '1', // 1=no grouping, 2=group users by project, 3=issuetype, 4=epic
    dateRange: {} as any, // user selected date range
    logFormat: '2', // worklog display format
    breakupMode: '1', // combine individual worklogs or not
    userDisplayFormat: '1', // User details display format
    fields: {} as any, // additional fields to be displayed in report
    daysToHide: '1', // 1=show all days, 2=hide non working days,3=hide days without worklog
    rIndicator: '1', // 1=thermometer, 2=bg highlight,0=none
    timeZone: '1',
    expandUsers: false,
    splitWorklogDays: false,

    sprintStartRounding: '1',
    sprintEndRounding: '1',

    // Filter settings
    jql: '',
    logFilterType: '1', // 1=Show all worklogs, 2=Logged before, 3=Logged after
    filterThrsType: '1', // 1=x days from log date,2=x days from last date,3=use date selected
    filterDays: 5, // number of days to use
    filterDate: new Date() as Date, // Date to use
    wlDateSelection: '1', // 1=Use updated date for filtering

    loadingData: false, // Whether currently report data is being pulled
    reportLoaded: false, // Is report data pulled for selected input

    disableAddingWL: false, // To disable adding worklog from report
    includePendingWorklogs: false,

    reportSource: undefined as ReportSource | undefined,
    pendingSummary: undefined as PendingSummary | undefined,

    selSprints: {} as SprintSelectionMap, // user input {[boardId]: {selected:true, range:0, custom:{ [sprintId]:true }}}
    sprintBoards: [] as AgileBoard[], // user selected sprint boards
    sprintList: {} as any,
    allSprints: {} as any,

    sprints: [] as any[],
    userExpnState: {} as any, // This would contain [uid]: true when user is expanded in group
    columnLayouts: {} as Record<string, TableColumnLayout>,
    //sprintsList_{boardId}:[{sprint}]
    //groupReport_{boardId}:{weeks:[],dates:[], groupedData:[{group}]}
};

export type WorklogReportState = typeof initialData & Record<string, any>;

export type WorklogDispatch = SetStateFunction<WorklogReportState>;

export interface WorklogGetState {
    (): WorklogReportState;
    <K extends keyof WorklogReportState>(name: K): WorklogReportState[K];
}

const worklogStoreContext = createStoreContext<WorklogReportState, Partial<WorklogReportState>>((init) => {
    const store = create<WorklogReportState>(() => ({ ...initialData, ...init }) as WorklogReportState, [], { cloneState: false });
    store.compute('derived', deriveReport, ['reportSource']);
    return store;
}, 'WorklogReportStore');

const withDerivedState = (state: WorklogReportState): WorklogReportState => ({ ...state, ...state.derived });

export const WorklogStoreProvider = worklogStoreContext.Provider;

export function useWorklogStore(): WorklogReportState {
    const state = worklogStoreContext.useStore();
    return useMemo(() => withDerivedState(state), [state]);
}

export function useWorklogDispatch(): WorklogDispatch {
    return worklogStoreContext.useStoreApi().setState;
}

export function useWorklogGetState(): WorklogGetState {
    const store = worklogStoreContext.useStoreApi();
    return useMemo(
        () =>
            ((name?: keyof WorklogReportState) => {
                const state = withDerivedState(store.getState(true));
                return name ? state[name] : state;
            }) as WorklogGetState,
        [store],
    );
}

export function getSettingsObj(data: any, opts?: any) {
    if (!data) {
        return {};
    }

    const {
        userListMode,
        timeframeType,
        reportUserGrp,
        dateRange,
        logFormat,
        breakupMode,
        timeZone,
        sprintStartRounding,
        sprintEndRounding,
        userDisplayFormat,
        fields,
        daysToHide,
        rIndicator,
        expandUsers,
        splitWorklogDays,
        includePendingWorklogs,
        jql,
        logFilterType,
        filterThrsType,
        filterDays,
        filterDate,
        wlDateSelection,
        sprintBoards,
        sprintList,
        selSprints = {},
        userGroups,
        flatTableSettings,
        columnLayouts,
    } = data;

    const toStore = removeUndefined({
        userListMode,
        timeframeType,
        reportUserGrp,
        dateRange,
        logFormat,
        breakupMode,
        timeZone,
        sprintStartRounding,
        sprintEndRounding,
        userDisplayFormat,
        fields,
        daysToHide,
        rIndicator,
        expandUsers,
        splitWorklogDays,
        includePendingWorklogs,
        jql,
        logFilterType,
        filterThrsType,
        filterDays,
        filterDate,
        wlDateSelection,
        sprintBoards,
        sprintList,
        selSprints,
        flatTableSettings: removeUndefined(flatTableSettings),
        columnLayouts,
    });

    if (filterDate && isToday(filterDate instanceof Date ? filterDate : new Date(filterDate))) {
        delete toStore.filterDate;
    }

    if (opts?.incUserGroups) {
        toStore.userGroups = userGroups;
    }

    return toStore;
}

export async function getInitialSettings(storedSettings?: any, addlSettings: any = {}) {
    const { $session, $usergroup } = inject('SessionService', 'UserGroupService');
    const { maxHours: maxHrs, projects, epicNameField, rapidViews: sprintBoardsFromSettings } = $session.CurrentUser;

    const maxHours = (maxHrs || 8) * 60 * 60;

    const settings = getSettingsObj(storedSettings);

    if (!settings.dateRange?.fromDate || !settings.dateRange?.toDate) {
        const now = new Date();
        settings.dateRange = { fromDate: startOfMonth(now), toDate: endOfMonth(now) };
    }

    if (sprintBoardsFromSettings?.length && !settings.sprintBoards?.length) {
        settings.sprintBoards = sprintBoardsFromSettings;
    }

    const addl = getSprintsList(settings);

    const userGroups = storedSettings?.userGroups || (await $usergroup.getUserGroups());

    return {
        userGroups,
        ...settings,
        ...addl,
        maxHours,
        projects,
        epicField: epicNameField?.id,
        sprintBoardsFromSettings,
        ...addlSettings, // This field is used for comparison when saving local settings
    };
}

export function getSprintsList({ sprintBoards, sprintList }: any) {
    if (!sprintBoards || !sprintList) {
        return { sprints: [], allSprints: {} };
    }

    const sprints = sprintBoards.map((b: any) => ({
        label: b.name,
        isGroup: true,
        items: sprintList[b.id]?.map(({ name, id }: any) => ({ value: id, label: name })),
    }));

    const allSprints = Object.keys(sprintList).reduce((obj: any, grp) => {
        sprintList[grp]?.forEach((spr: any) => (obj[spr.id] = spr));
        return obj;
    }, {});

    return { sprints, allSprints };
}

function removeUndefined(obj: any) {
    if (typeof obj !== 'object') {
        return obj;
    }

    Object.keys(obj).forEach((k) => {
        if (typeof obj[k] === 'undefined') {
            delete obj[k];
        }
    });

    return obj;
}
