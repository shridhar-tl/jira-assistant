import { useCallback, useRef, useState } from 'react';

import { GadgetActionType } from '@/constants';
import type { WorklogCalendarEntry } from '@/types';

import { Button } from '@components';

import AddWorklog from '../dialogs/AddWorklog';
import GroupEditor from '../dialogs/GroupEditor';
import { inject } from '../services/injector';
import { getErrorMessage } from '../utils';

import { GadgetContainer, useBaseGadget, type BaseGadgetProps } from './BaseGadget';
import { GadgetTitle } from './constants';
import { fetchData, groupsChanged, worklogAdded } from './WorklogReport/actions';
import {
    getInitialSettings,
    getSettingsObj,
    getSprintsList,
    useWorklogDispatch,
    useWorklogGetState,
    useWorklogStore,
} from './WorklogReport/datastore';
import Report from './WorklogReport/Report';
import CustomActions from './WorklogReport/settings/CustomActions';
import SettingsDialog from './WorklogReport/settings/SettingsDialog';
import type { ReportSettingsChanged } from './WorklogReport/useReportColumnLayout';
import withWorklogStore from './WorklogReport/withWorklogStore';
import WorklogReportInfo from './WorklogReport/WorklogReportInfo';

const reportErrorMessage = 'Unable to generate the report. Look at console log for more details';
const worklogUpdateErrorMessage = 'The worklog is saved, but the report could not be updated with it. Refresh the report to see it.';

interface WorklogDoneResult {
    added?: WorklogCalendarEntry;
}

function WorklogReportInner(props: BaseGadgetProps) {
    const gadgetHook = useBaseGadget(props, {
        title: GadgetTitle.WorklogReport,
    });

    const [showSettings, setShowSettings] = useState(false);
    const [showGroupsPopup, setShowGroupsPopup] = useState(false);

    const state = useWorklogStore();
    const dispatch = useWorklogDispatch();
    const getState = useWorklogGetState();

    const { reportLoaded, loadingData, showWorklogPopup, worklogItem, userGroups } = state;

    const selSprintsRef = useRef<any>(state.selSprints);
    const dateRangeRef = useRef<any>(state.dateRange);

    const saveSettings = useCallback(
        async (opts?: { incUserGroups?: boolean }, overrideState?: any) => {
            const { $config } = inject('ConfigService');
            const stateToUse = overrideState ? { ...getState(), ...overrideState } : getState();
            const settings = getSettingsObj(stateToUse, opts);

            if (props.isGadget) {
                props.onAction?.({ type: GadgetActionType.SettingsChanged, data: { reportSettings: settings } }, props.model, props.index);
            } else {
                await $config.saveSettings('reports_WorklogReport', settings);
            }
        },
        [props, getState],
    );

    const reportSettingsChanged = useCallback<ReportSettingsChanged>((changes) => void saveSettings(undefined, changes), [saveSettings]);

    const refreshData = useCallback(async () => {
        selSprintsRef.current = getState().selSprints;
        dateRangeRef.current = getState().dateRange;

        gadgetHook.setIsLoading(true);
        try {
            await fetchData(dispatch, getState)();
        } catch (err: unknown) {
            console.error('Error generating worklog report:', err);
            const { $message } = inject('MessageService');
            $message.error(getErrorMessage(err, reportErrorMessage), 'Worklog report');
        } finally {
            gadgetHook.setIsLoading(false);
        }
    }, [dispatch, getState, gadgetHook]);

    const inputChanged = useCallback(() => {
        const currentState = getState();
        if (selSprintsRef.current !== currentState.selSprints || dateRangeRef.current !== currentState.dateRange) {
            saveSettings();
            refreshData();
        }
    }, [saveSettings, refreshData, getState]);

    const handleSettingsHide = useCallback(
        async (result?: any) => {
            setShowSettings(false);
            if (result) {
                const { modifiedSettings } = result;
                dispatch(modifiedSettings);
                await saveSettings(undefined, modifiedSettings);
                const mergedState = { ...getState(), ...modifiedSettings };
                dispatch(getSprintsList(mergedState));
            }
        },
        [dispatch, getState, saveSettings],
    );

    const handleGroupsHide = useCallback(
        (groups?: any[]) => {
            setShowGroupsPopup(false);
            if (groups && Array.isArray(groups)) {
                groupsChanged(dispatch)(groups);
                if (props.isGadget) {
                    saveSettings({ incUserGroups: true });
                }
            }
        },
        [dispatch, props.isGadget, saveSettings],
    );

    const { setIsLoading, performAction } = gadgetHook;

    const handleWorklogDone = useCallback(
        async (result?: WorklogDoneResult) => {
            dispatch({ showWorklogPopup: false, worklogItem: null });
            const worklog = result?.added?.sourceObject;
            if (!worklog) {
                return;
            }

            performAction(GadgetActionType.WorklogModified);
            setIsLoading(true);
            try {
                await worklogAdded(dispatch, getState)(worklog);
            } catch (err: unknown) {
                console.error('Error updating worklog report with added worklog:', err);
                const { $message } = inject('MessageService');
                $message.error(getErrorMessage(err, worklogUpdateErrorMessage), 'Worklog report');
            } finally {
                setIsLoading(false);
            }
        },
        [dispatch, getState, performAction, setIsLoading],
    );

    const handleWorklogHide = useCallback(() => {
        dispatch({ showWorklogPopup: false, worklogItem: null });
    }, [dispatch]);

    const renderCustomActions = () => (
        <>
            {!showSettings && <CustomActions onInputChanged={inputChanged} showGroupsPopup={() => setShowGroupsPopup(true)} />}
            <Button
                layout="plain"
                leftIcon={<i className="fa fa-cogs" />}
                onClick={() => setShowSettings(true)}
                title="Show settings"
                size="sm"
            />
        </>
    );

    return (
        <GadgetContainer
            {...props}
            gadgetHook={gadgetHook}
            customActions={renderCustomActions()}
            refreshData={refreshData}
        >
            <div className="worklog-report-container">
                {showSettings && <SettingsDialog onHide={handleSettingsHide} />}
                {showGroupsPopup && <GroupEditor groups={userGroups} onHide={handleGroupsHide} />}
                {!reportLoaded && !loadingData && <WorklogReportInfo />}
                {reportLoaded && <Report isLoading={loadingData} onSettingsChanged={reportSettingsChanged} />}
                {showWorklogPopup && (
                    <AddWorklog worklog={worklogItem} onDone={handleWorklogDone} onHide={handleWorklogHide} uploadImmediately={true} />
                )}
            </div>
        </GadgetContainer>
    );
}

export const WorklogReport = withWorklogStore(WorklogReportInner, ({ isGadget, settings }: BaseGadgetProps) => {
    let storedSettings: any;

    if (isGadget) {
        storedSettings = settings?.reportSettings;
    } else {
        const { $session } = inject('SessionService');
        storedSettings = $session.pageSettings?.reports_WorklogReport;
    }

    return getInitialSettings(storedSettings || {});
});
