import { lazy, Suspense, useCallback, useEffect } from 'react';

import { withInitParams } from '@/layouts/initialization/index.plugin';
import EditorBody from '@/pages/reports/pivot-report/editor/body';
import { PivotStoreProvider, toggleParameters, usePivotStore, usePivotStoreApi } from '@/pages/reports/pivot-report/store/pivot-store';
import type { PivotReportDefinition } from '@/pages/reports/pivot-report/types';
import { loadReportDefinition } from '@/pages/reports/pivot-report/utils/common';
import { generateReport } from '@/pages/reports/pivot-report/viewer/generator';

import { BlockLoading, Button } from '@components';

import withSimpleAuth from '../../../layouts/authorization/simple-auth';
import GadgetMessage from '../../components/GadgetMessage';
import { type DashboardItemProps, getDashboardItemConfig, isDashboardItemEdit } from '../../dashboard-host';

import type { PivotWidgetSettings } from './settings';

const EditConfig = lazy(() => import('./EditConfig'));

function PivotReportWidget({ jiraContext }: DashboardItemProps) {
    const settings = getDashboardItemConfig<PivotWidgetSettings>(jiraContext);

    if (isDashboardItemEdit(jiraContext)) {
        return (
            <Suspense fallback={<BlockLoading text="Loading..." />}>
                <EditConfig settings={settings} />
            </Suspense>
        );
    }

    if (!settings.report) {
        return <GadgetMessage icon="fa-table-cells" title="No report chosen" text="Edit the widget to choose the pivot report to be shown." />;
    }

    return (
        <PivotStoreProvider init={{ savedParameterValues: settings.parameters }}>
            <PivotWidgetDisplay report={settings.report} />
        </PivotStoreProvider>
    );
}

interface PivotWidgetDisplayProps {
    report: PivotReportDefinition;
}

function PivotWidgetDisplay({ report }: PivotWidgetDisplayProps) {
    const store = usePivotStoreApi();
    const hasParams = usePivotStore(({ parameters }) => Object.keys(parameters).length > 0);
    const refresh = useCallback(() => generateReport(store), [store]);
    const showParameters = useCallback(() => toggleParameters(store), [store]);

    useEffect(() => {
        loadReportDefinition(store, report);
    }, [store, report]);

    return (
        <div className="flex h-150 flex-col widget:h-full">
            <div className="flex shrink-0 items-center gap-2 border-b border-(--border-primary) px-2 py-1">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-(--text-primary)">{report.queryName}</span>
                {hasParams && (
                    <Button
                        layout="plain"
                        size="sm"
                        leftIcon={<i className="fa fa-list-check" />}
                        onClick={showParameters}
                        title="Change report parameters"
                    />
                )}
                <Button layout="plain" size="sm" leftIcon={<i className="fa fa-refresh" />} onClick={refresh} title="Refresh" />
            </div>
            <div className="min-h-0 flex-1">
                <EditorBody hideReportInfo />
            </div>
        </div>
    );
}

export default withInitParams(withSimpleAuth(PivotReportWidget));
