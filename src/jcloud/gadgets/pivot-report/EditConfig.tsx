import { useCallback, useEffect, useMemo, useState } from 'react';

import ParameterFields from '@/pages/reports/pivot-report/editor/body/parameters/ParameterFields';
import ReportErrorsSummary from '@/pages/reports/pivot-report/editor/body/ReportErrorsSummary';
import { PivotStoreProvider, usePivotStore, usePivotStoreApi } from '@/pages/reports/pivot-report/store/pivot-store';
import { getParameterValues } from '@/pages/reports/pivot-report/store/report-parameters';
import type { PivotReportDefinition, ReportParameterValue, SavedPivotReport } from '@/pages/reports/pivot-report/types';
import { loadReportDefinitionParameters } from '@/pages/reports/pivot-report/utils/common';

import { inject } from '@services';

import { Dropdown, type ComponentEvent } from '@components';

import ConfigPanel from '../../components/ConfigPanel';
import ConfigSection from '../../components/ConfigSection';
import useDashboardItemConfig from '../../useDashboardItemConfig';

import { getSettingsError, toWidgetReport, type PivotWidgetSettings } from './settings';

interface EditConfigProps {
    settings: PivotWidgetSettings;
}

const reportHelpText =
    'Reports saved in Jira Assistant from this browser are listed. The latest version of the chosen report is kept in the widget when it is saved.';
const parametersHelpText = 'Values used every time the widget is shown. They can be changed on the widget for the time being.';
const noReportsMessage = 'No pivot reports saved yet. Create a pivot report in Jira Assistant and come back to choose it.';

export default function EditConfig({ settings: initialSettings }: EditConfigProps) {
    const { settings, saveError, update } = useDashboardItemConfig({ hostType: 'widget', initialSettings, validate: getSettingsError });
    const [reports, setReports] = useState<SavedPivotReport[]>();
    const { reportId, report } = settings;
    const initialReportId = initialSettings.reportId;

    useEffect(() => {
        const { $report } = inject('ReportService');

        $report
            .getReportDefinitions<SavedPivotReport>('pivot')
            .catch((err: unknown) => {
                console.error('Unable to load the pivot reports', err);
                return [];
            })
            .then((list) => {
                setReports(list);
                const latest = list.find(({ id }) => id === initialReportId);
                if (latest) {
                    update({ report: toWidgetReport(latest) });
                }
            });
    }, [initialReportId, update]);

    const options = useMemo(() => {
        const items = (reports || []).map(({ id, queryName }) => ({ value: id, label: queryName }));

        return reportId && report && !items.some(({ value }) => value === reportId) ? [{ value: reportId, label: report.queryName }, ...items] : items;
    }, [reports, reportId, report]);

    const chooseReport = useCallback(
        ({ value }: ComponentEvent<number>) => {
            const chosen = reports?.find(({ id }) => id === value);
            if (chosen) {
                update({ reportId: chosen.id, report: toWidgetReport(chosen), parameters: {} });
            }
        },
        [reports, update],
    );

    const updateParameters = useCallback((parameters: Record<string, ReportParameterValue>) => update({ parameters }), [update]);

    return (
        <ConfigPanel saveError={saveError}>
            <ConfigSection icon="fa-table-cells" title="Pivot report" description={reportHelpText}>
                <Dropdown value={reportId} options={options} onChange={chooseReport} placeholder="Choose the pivot report" loading={!reports} />
                {reports && !options.length && <p className="mt-2 text-xs text-(--text-secondary)">{noReportsMessage}</p>}
            </ConfigSection>
            {report && (
                <PivotStoreProvider key={reportId} init={{ savedParameterValues: settings.parameters }}>
                    <ReportParametersConfig report={report} onChange={updateParameters} />
                </PivotStoreProvider>
            )}
        </ConfigPanel>
    );
}

interface ReportParametersConfigProps {
    report: PivotReportDefinition;
    onChange: (parameters: Record<string, ReportParameterValue>) => void;
}

function ReportParametersConfig({ report, onChange }: ReportParametersConfigProps) {
    const store = usePivotStoreApi();
    const isLoading = usePivotStore(({ isLoadingReport }) => isLoadingReport);
    const reportErrors = usePivotStore(({ reportErrors }) => reportErrors);
    const hasParameters = usePivotStore(({ parameters }) => Object.keys(parameters).length > 0);

    useEffect(() => {
        loadReportDefinitionParameters(store, report);
    }, [store, report]);

    useEffect(
        () =>
            store.on('change', 'parameters,isLoadingReport', ({ parameters, isLoadingReport, reportErrors }) => {
                if (!isLoadingReport && !reportErrors) {
                    onChange(getParameterValues(parameters));
                }
            }),
        [store, onChange],
    );

    if (isLoading) {
        return (
            <div className="flex items-center gap-2 text-sm text-(--text-secondary)">
                <span className="fa fa-spinner fa-spin" /> Loading the report...
            </div>
        );
    }

    if (reportErrors) {
        return <ReportErrorsSummary errors={reportErrors} />;
    }

    if (!hasParameters) {
        return null;
    }

    return (
        <ConfigSection icon="fa-list-check" title="Report parameters" description={parametersHelpText}>
            <ParameterFields />
        </ConfigSection>
    );
}
