import type { PivotReportDefinition, ReportParameterValue, SavedPivotReport } from '@/pages/reports/pivot-report/types';

export interface PivotWidgetSettings {
    reportId?: number;
    report?: PivotReportDefinition;
    parameters?: Record<string, ReportParameterValue>;
}

const reportRequiredMessage = 'Choose the pivot report to be shown.';

export function getSettingsError({ report }: PivotWidgetSettings): string | null {
    return report ? null : reportRequiredMessage;
}

/**
 * The widget is shown to everyone having access to the dashboard, so the definition is kept in the widget instead of referring to the report of the browser
 */
export function toWidgetReport({
    queryName,
    reportType,
    dataSourceType,
    jql,
    sprintBoards,
    sprintSelection,
    fields,
    sprintsParameter,
    columnWidths,
}: SavedPivotReport): PivotReportDefinition {
    return { queryName, reportType, dataSourceType, jql, sprintBoards, sprintSelection, fields, sprintsParameter, columnWidths };
}
