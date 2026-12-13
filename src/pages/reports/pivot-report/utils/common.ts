import { recordRatingSuccess } from '@/stores/rating-prompt-store';

import { inject } from '@services';

import { notifyReportsListChanged } from '@components/ReportSelectList';

import { Dialog } from '@dialogs/CommonDialog';

import { getSampleReport } from '../samples';
import { normalizeReportDefinition } from '../store/pivot-config';
import {
    getBlankReportDefinition,
    getDefinition,
    selectItem,
    setDefinition,
    setReportOutput,
    updateDefinition,
    type PivotStore,
} from '../store/pivot-store';
import type { JiraField, PivotReportDefinition } from '../types';
import { cancelReportGeneration, generateReport, loadReportParameters } from '../viewer/generator';

import { resolveFieldReferences } from './field-references';
import { fillFieldsList } from './fields';

export async function saveReport(store: PivotStore) {
    const { hasChanges, ...report } = getDefinition(store);

    return saveReportToDb(report);
}

export async function saveReportAs(store: PivotStore, queryName: string, copy?: boolean) {
    const { hasChanges, ...report } = getDefinition(store);
    report.queryName = queryName;

    if (copy) {
        delete report.id;
    }

    const saved = await saveReportToDb(report);
    if (!copy && report.id) {
        updateDefinition(store, { queryName });
    }

    return saved;
}

async function saveReportToDb(report: PivotReportDefinition) {
    const { id } = report;

    const { $report } = inject('ReportService');

    const newId = await $report.saveQuery(report, true);
    notifyReportsListChanged();
    recordRatingSuccess();

    if (id === newId) {
        return false;
    }

    return $report.getReportDefinition(newId);
}

export function getReportsHomePath(userId: string) {
    return `/${userId}/reports/pivot`;
}

export function getReportPath(userId: string, reportId: number | string) {
    return `${getReportsHomePath(userId)}/${reportId}`;
}

export function getNewReportPath(userId: string) {
    return `${getReportsHomePath(userId)}/new`;
}

export function getSampleReportPath(userId: string, sampleId: string) {
    return `${getReportsHomePath(userId)}/sample/${sampleId}`;
}

export async function deleteReport(id: number, queryName: string): Promise<boolean> {
    try {
        await Dialog.confirmDelete(`Are you sure to delete the report named "${queryName}" permanently?`);
    } catch {
        return false;
    }

    const { $report, $message, $analytics } = inject('ReportService', 'MessageService', 'AnalyticsService');

    await $report.deleteSavedQuery([id]);
    notifyReportsListChanged();
    $message.success(`Pivot report "${queryName}" deleted successfully`);
    $analytics.trackEvent('Pivot Report Deleted', '');

    return true;
}

export interface ReportSource {
    reportId?: string;
    sampleId?: string;
}

const loadFailedMessage = 'Unable to load the report from Jira. Look at console log for more details';

const latestLoadIds = new WeakMap<PivotStore, number>();

function isLatestLoad(store: PivotStore, loadId: number) {
    return latestLoadIds.get(store) === loadId;
}

function startLoad(store: PivotStore, isLoadingReport: boolean) {
    const loadId = (latestLoadIds.get(store) ?? 0) + 1;
    latestLoadIds.set(store, loadId);
    cancelReportGeneration(store);
    setReportOutput(store, { isLoadingReport });
    selectItem(store);
    store.setState({ parameters: {} });

    return loadId;
}

async function runReportLoad(store: PivotStore, load: (loadId: number) => Promise<void>) {
    const loadId = startLoad(store, true);
    updateDefinition(store, { queryName: '' });

    try {
        await load(loadId);
    } catch (err) {
        console.error('Unable to load the pivot report:- ', err);
        if (isLatestLoad(store, loadId)) {
            setReportOutput(store, { reportErrors: [loadFailedMessage] });
        }
    } finally {
        if (isLatestLoad(store, loadId)) {
            store.setState({ isLoadingReport: false });
        }
    }
}

export async function loadReport(store: PivotStore, { reportId, sampleId }: ReportSource) {
    if (!reportId && !sampleId) {
        startLoad(store, false);
        setDefinition(store, getBlankReportDefinition());
        return;
    }

    await runReportLoad(store, (loadId) => (sampleId ? loadSampleReport(store, sampleId, loadId) : loadSavedReport(store, reportId!, loadId)));
}

/**
 * Shows the report whose definition is already available, like the one kept within a dashboard gadget
 */
export async function loadReportDefinition(store: PivotStore, report: PivotReportDefinition, columnWidths?: Record<string, number>) {
    await runReportLoad(store, async (loadId) => {
        const customFields = await fillFieldsList();
        if (!isLatestLoad(store, loadId)) {
            return;
        }

        const definition = normalizeReportDefinition(report);
        await applyReportDefinition(store, columnWidths ? { ...definition, columnWidths } : definition, customFields);
    });
}

/**
 * Lists the parameters of the report to choose their values, without generating the report
 */
export async function loadReportDefinitionParameters(store: PivotStore, report: PivotReportDefinition) {
    await runReportLoad(store, async (loadId) => {
        const customFields = await fillFieldsList();
        if (!isLatestLoad(store, loadId)) {
            return;
        }

        setResolvedDefinition(store, normalizeReportDefinition(report), customFields);
        await loadReportParameters(store);
    });
}

function setResolvedDefinition(store: PivotStore, definition: PivotReportDefinition, customFields: JiraField[]) {
    setDefinition(store, { ...definition, fields: resolveFieldReferences(definition.fields, customFields) });
}

async function applyReportDefinition(store: PivotStore, definition: PivotReportDefinition, customFields: JiraField[]) {
    setResolvedDefinition(store, definition, customFields);
    await generateReport(store);
}

async function loadSavedReport(store: PivotStore, reportId: string, loadId: number) {
    const { $report, $message } = inject('ReportService', 'MessageService');
    const [report, customFields] = await Promise.all([$report.getReportDefinition(parseInt(reportId)), fillFieldsList()]);
    if (!isLatestLoad(store, loadId)) {
        return;
    }

    if (!report) {
        setDefinition(store, getBlankReportDefinition());
        $message.error(`The report id "${reportId}" is invalid or the report has been deleted.`, 'Report Not Found');
        return;
    }

    if (report.reportType !== 'pivot') {
        setDefinition(store, getBlankReportDefinition());
        $message.error(`The report "${report.queryName}" is not a valid Pivot Report.`, 'Report Incompatible');
        return;
    }

    await applyReportDefinition(store, normalizeReportDefinition(report), customFields);
}

async function loadSampleReport(store: PivotStore, sampleId: string, loadId: number) {
    const sample = getSampleReport(sampleId);

    if (!sample) {
        setDefinition(store, getBlankReportDefinition());
        const { $message } = inject('MessageService');
        $message.error(`The sample report "${sampleId}" is not available.`, 'Sample Not Found');
        return;
    }

    let customFields: JiraField[];
    try {
        customFields = await fillFieldsList();
    } catch (err) {
        console.error('Unable to pull the fields of Jira to load the sample report', err);
        customFields = [];
    }

    if (!isLatestLoad(store, loadId)) {
        return;
    }

    const definition = normalizeReportDefinition({
        ...getBlankReportDefinition(),
        ...structuredClone(sample.definition),
        queryName: sample.title,
        sampleId: sample.id,
    });

    await applyReportDefinition(store, definition, customFields);
}
