import { usePivotStore } from '../../store/pivot-store';
import type { ReportParameters as ReportParameterMap } from '../../types';

import GroupTable from './group-table';
import ReportParameters from './parameters/ReportParameters';
import ReportErrorsSummary from './ReportErrorsSummary';
import ReportInfo from './ReportInfo';

interface EditorBodyProps {
    hideReportInfo?: boolean;
    onColumnWidthsChange?: (columnWidths?: Record<string, number>) => void;
    onParametersSubmit?: (parameters: ReportParameterMap) => void;
}

export default function EditorBody({ hideReportInfo, onColumnWidthsChange, onParametersSubmit }: EditorBodyProps) {
    const hasReportData = usePivotStore(({ reportData }) => !!reportData);
    const hasNoRows = usePivotStore(({ reportData }) => !!reportData && !reportData.body.length);
    const reportErrors = usePivotStore(({ reportErrors }) => reportErrors);
    const isFetching = usePivotStore(({ isFetching }) => isFetching);
    const isLoadingReport = usePivotStore(({ isLoadingReport }) => isLoadingReport);
    const showParameters = usePivotStore(({ showParameters }) => showParameters);

    if (isFetching) {
        return (
            <div className="flex h-full items-center justify-center p-6">
                <div className="flex max-w-md flex-col items-center gap-3 text-center">
                    <span className="fa fa-spinner fa-spin text-2xl text-(--primary-color)" />
                    <strong className="text-sm text-(--text-primary)">Pulling the issues from Jira...</strong>
                    <span className="text-xs text-(--text-secondary)">
                        This may take a while depending on the number of issues being pulled.
                    </span>
                </div>
            </div>
        );
    }

    if (isLoadingReport) {
        return (
            <div className="flex h-full items-center justify-center p-6">
                <span className="fa fa-spinner fa-spin text-2xl text-(--primary-color)" title="Loading the report..." />
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col">
            {reportErrors && <ReportErrorsSummary errors={reportErrors} />}
            {showParameters && <ReportParameters onSubmit={onParametersSubmit} />}
            {hasNoRows && !showParameters && <NoIssuesFound />}
            {hasReportData && !hasNoRows && <GroupTable onColumnWidthsChange={onColumnWidthsChange} />}
            {!hasReportData && !showParameters && !hideReportInfo && <ReportInfo />}
        </div>
    );
}

function NoIssuesFound() {
    return (
        <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <span className="fa fa-magnifying-glass text-3xl text-(--text-tertiary)" />
            <strong className="text-base text-(--text-primary)">No issues found</strong>
            <span className="max-w-md text-sm text-(--text-secondary)">
                None of the issues pulled from Jira matched the report definition. Verify the JQL, the selected sprints and the filters used
                in the fields.
            </span>
        </div>
    );
}
