import { recordRatingIssue, recordRatingSuccess } from '@/stores/rating-prompt-store';

import { getIssueSearchJql } from '../store/pivot-config';
import { getDefinition, getPivotState, setReportOutput, type PivotStore } from '../store/pivot-store';
import { syncReportParameters } from '../store/report-parameters';
import type { PivotFieldConfig, ReportData, ReportParameterDefinition, ReportParameters } from '../types';
import { mergeParameterDefinitions, resolveJqlParameters } from '../utils/jql-parameters';
import { sprintsParameterKey } from '../utils/sprints-parameter';

import { getMaxDepth, processColumns, spanLeafHeaders } from './column-utils';
import { fetchData } from './common-utils';
import { isReportDefinitionValid } from './report-validator';
import { generateRowGroupBody, processRowField } from './row-utils';

const noSprintsAvailableMessage =
    'None of the selected sprints are available in the chosen agile boards. Select different sprints to pull the issues from Jira';

const latestRunIds = new WeakMap<PivotStore, number>();

function startNewRun(store: PivotStore) {
    const runId = (latestRunIds.get(store) ?? 0) + 1;
    latestRunIds.set(store, runId);

    return runId;
}

export function cancelReportGeneration(store: PivotStore) {
    startNewRun(store);
}

export async function generateReport(store: PivotStore) {
    const runId = startNewRun(store);
    const isStale = () => runId !== latestRunIds.get(store);

    const resolved = await resolveParameters(store, isStale);
    if (!resolved) {
        return;
    }

    const { scope, hasMissingValues } = resolved;
    if (hasMissingValues) {
        setReportOutput(store, { showParameters: true });
        return;
    }

    store.setState({ reportErrors: undefined, isFetching: true });

    try {
        const jql = await getIssueSearchJql(store);
        if (isStale()) {
            return;
        }
        if (jql === undefined) {
            setReportOutput(store, { reportErrors: [noSprintsAvailableMessage] });
            return;
        }

        const issues = await fetchData(jql, getDefinition(store).fields, scope);
        if (isStale()) {
            return;
        }

        const { definition, parameters } = getPivotState(store);
        const reportData: ReportData = {
            header: new Array(getMaxDepth(definition.fields)).fill(null).map(() => []),
            body: [],
            footer: [],
        };

        generateFieldHeaders(reportData, issues, definition.fields, parameters);
        generateRowGroupBody(reportData, issues);

        setReportOutput(store, { reportData });
        recordRatingSuccess();
    } catch (err: any) {
        if (isStale()) {
            return;
        }

        let reportErrors = ['Unknown error occurred while generating report. Look at console log for more details'];
        if (err.status === 400) {
            reportErrors = err.error?.errorMessages || reportErrors;
        }

        console.error('Error generating pivot report:- ', err);
        recordRatingIssue();
        setReportOutput(store, { reportErrors });
    }
}

function generateFieldHeaders(reportData: ReportData, issues: any[], fields: PivotFieldConfig[], parameters: ReportParameters) {
    const rowSpan = reportData.header.length;

    let prevRow: any;
    fields.forEach((field) => {
        if (field.colGroup) {
            processColumns([field], { header: reportData.header, parameters }, issues);
        } else {
            prevRow = processRowField(field, prevRow, reportData, rowSpan, parameters);
        }
    });

    spanLeafHeaders(reportData.header);
}

type ParameterDefinitions = Record<string, ReportParameterDefinition>;

/**
 * Parameters of the data source are listed ahead of the parameters used within the fields
 */
async function collectReportParameters(store: PivotStore, { [sprintsParameterKey]: sprints, ...fieldParameters }: ParameterDefinitions) {
    const { jql } = getDefinition(store);
    const { parameters: jqlParameters, errors } = await resolveJqlParameters(jql?.trim() || '');
    const parameters: ParameterDefinitions = sprints ? { [sprintsParameterKey]: sprints } : {};

    mergeParameterDefinitions(parameters, jqlParameters, errors);
    mergeParameterDefinitions(parameters, fieldParameters, errors);

    if (errors.length) {
        setReportOutput(store, { reportErrors: errors });
        return;
    }

    return parameters;
}

/**
 * Lists the parameters of the report along with their values, without pulling the issues from Jira
 */
export async function loadReportParameters(store: PivotStore) {
    const runId = startNewRun(store);

    await resolveParameters(store, () => runId !== latestRunIds.get(store));
}

async function resolveParameters(store: PivotStore, isStale: () => boolean) {
    const scope = isReportDefinitionValid(store);
    if (!scope) {
        return;
    }

    const parameterDefinitions = await collectReportParameters(store, scope.parameters);
    if (isStale() || !parameterDefinitions) {
        return;
    }

    return { scope, hasMissingValues: syncReportParameters(store, parameterDefinitions) };
}
