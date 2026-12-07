import type { WorklogReportState } from './datastore';
import { deriveRangeReport } from './range-report';
import { getPendingSummary } from './report-source';
import { deriveSprintReport } from './sprint-report';

export function deriveReport({ reportSource }: WorklogReportState): Partial<WorklogReportState> {
    if (!reportSource) {
        return { pendingSummary: undefined };
    }

    if (reportSource.type === 'range') {
        const report = deriveRangeReport(reportSource);
        return { ...report, pendingSummary: getPendingSummary(report.flatWorklogs) };
    }

    const report = deriveSprintReport(reportSource);
    const flatWorklogs = reportSource.boards.flatMap(({ boardId }) => report[`flatWorklogs_${boardId}`] || []);
    return { ...report, pendingSummary: getPendingSummary(flatWorklogs) };
}
