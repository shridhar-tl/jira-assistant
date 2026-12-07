import { useCallback } from 'react';

import type { TableColumnLayout } from '@components/shared';

import { useWorklogDispatch, useWorklogGetState, useWorklogStore, type WorklogReportState } from './datastore';

export type ReportSettingsChanged = (changes?: Partial<WorklogReportState>) => void;

export type ReportGridKey = 'issueDayWise' | 'userProjectWise';

export default function useReportColumnLayout(gridKey: ReportGridKey, onSettingsChanged?: ReportSettingsChanged) {
    const columnLayout: TableColumnLayout | undefined = useWorklogStore().columnLayouts?.[gridKey];
    const dispatch = useWorklogDispatch();
    const getState = useWorklogGetState();

    const onColumnLayoutChange = useCallback(
        (layout: TableColumnLayout) => {
            const columnLayouts = { ...getState('columnLayouts'), [gridKey]: layout };
            dispatch({ columnLayouts });
            onSettingsChanged?.({ columnLayouts });
        },
        [gridKey, dispatch, getState, onSettingsChanged],
    );

    return { columnLayout, onColumnLayoutChange };
}
