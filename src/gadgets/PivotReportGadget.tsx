import { useCallback, useEffect, useState } from 'react';

import { useNavigate, useParams } from 'react-router';

import { inject } from '@services';

import { Button } from '@components';

import EditorBody from '../pages/reports/pivot-report/editor/body';
import { PivotStoreProvider, toggleParameters, usePivotStore, usePivotStoreApi } from '../pages/reports/pivot-report/store/pivot-store';
import { getParameterValues } from '../pages/reports/pivot-report/store/report-parameters';
import type { PivotReportDefinition, ReportParameters, ReportParameterValue } from '../pages/reports/pivot-report/types';
import { getReportPath, loadReportDefinition } from '../pages/reports/pivot-report/utils/common';
import { generateReport } from '../pages/reports/pivot-report/viewer/generator';

import { GadgetContainer, useBaseGadget, type BaseGadgetProps } from './BaseGadget';

export interface PivotReportGadgetProps extends BaseGadgetProps {
    reportId: string;
    title: string;
}

interface PivotGadgetSettings {
    parameters?: Record<string, ReportParameterValue>;
    columnWidths?: Record<string, number>;
}

type LoadState = 'loading' | 'missing' | 'ready';

export default function PivotReportGadget(props: PivotReportGadgetProps) {
    const settings = props.settings as PivotGadgetSettings | undefined;

    return (
        <PivotStoreProvider init={{ savedParameterValues: settings?.parameters }}>
            <PivotReportGadgetContent {...props} />
        </PivotStoreProvider>
    );
}

function PivotReportGadgetContent(props: PivotReportGadgetProps) {
    const { reportId, title } = props;
    const store = usePivotStoreApi();
    const navigate = useNavigate();
    const { userId = '' } = useParams<{ userId?: string }>();
    const [loadState, setLoadState] = useState<LoadState>('loading');
    const reportName = usePivotStore(({ definition }) => definition.queryName);
    const hasParams = usePivotStore(({ parameters }) => Object.keys(parameters).length > 0);
    const isReady = loadState === 'ready';

    const gadgetHook = useBaseGadget(props, { title: (isReady && reportName) || title || 'Pivot report', className: 'pivot-report-gadget' });
    const { settingsRef, saveSettings } = gadgetHook;

    useEffect(() => {
        let active = true;
        const { $report } = inject('ReportService');

        $report.getReportDefinition(parseInt(reportId)).then(
            (report: PivotReportDefinition | undefined) => {
                if (!active) {
                    return;
                }

                if (report?.reportType !== 'pivot') {
                    setLoadState('missing');
                    return;
                }

                setLoadState('ready');
                loadReportDefinition(store, report, (settingsRef.current as PivotGadgetSettings).columnWidths);
            },
            () => active && setLoadState('missing'),
        );

        return () => {
            active = false;
        };
    }, [store, reportId, settingsRef]);

    const updateSettings = useCallback(
        (changes: PivotGadgetSettings) => {
            settingsRef.current = { ...settingsRef.current, ...changes };
            saveSettings();
        },
        [settingsRef, saveSettings],
    );

    const handleParametersSubmit = useCallback(
        (parameters: ReportParameters) => updateSettings({ parameters: getParameterValues(parameters) }),
        [updateSettings],
    );

    const handleColumnWidthsChange = useCallback((columnWidths?: Record<string, number>) => updateSettings({ columnWidths }), [updateSettings]);

    const refresh = useCallback(() => generateReport(store), [store]);
    const openReport = useCallback(() => navigate(getReportPath(userId, reportId)), [navigate, userId, reportId]);

    const customActions = isReady && (
        <>
            {hasParams && (
                <Button
                    layout="plain"
                    size="sm"
                    leftIcon={<i className="fa fa-list-check" />}
                    onClick={() => toggleParameters(store)}
                    title="Change report parameters"
                />
            )}
            <Button layout="plain" size="sm" leftIcon={<i className="fa fa-edit" />} onClick={openReport} title="Open in Pivot Report" />
        </>
    );

    return (
        <GadgetContainer {...props} gadgetHook={gadgetHook} customActions={customActions} refreshData={isReady ? refresh : undefined}>
            {loadState === 'loading' && <div className="p-6 text-center text-sm text-(--text-secondary)">Loading report…</div>}
            {loadState === 'missing' && (
                <div className="p-6 text-center text-sm text-(--text-secondary)">
                    This report no longer exists. Remove the gadget or choose another report.
                </div>
            )}
            {isReady && (
                <div className="flex min-h-80 flex-col">
                    <EditorBody
                        hideReportInfo
                        onParametersSubmit={handleParametersSubmit}
                        onColumnWidthsChange={handleColumnWidthsChange}
                    />
                </div>
            )}
        </GadgetContainer>
    );
}
