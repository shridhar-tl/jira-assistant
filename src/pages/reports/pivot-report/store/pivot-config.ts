import { useCallback } from 'react';

import { getOrderByClause, joinJql, stripOrderBy } from '@/gadgets/shared/jira-query-utils';
import { getPathValue } from '@/utils/helpers';

import {
    cleanSprintSelection,
    customSprintRange,
    getSprintFilterJql,
    syncBoardSelection,
    toAgileBoards,
    type AgileBoard,
    type SprintSelectionMap,
} from '@components/shared/sprint-selector';

import {
    jqlDataSource,
    sprintDataSource,
    type PivotDataSourceType,
    type PivotFieldConfig,
    type PivotReportDefinition,
    type SprintsParameterConfig,
} from '../types';
import { normalizeDateRange } from '../utils/date-range';
import { getQueryFieldsForKey } from '../utils/derived-sources';
import { applyJqlParameters } from '../utils/jql-parameters';
import { getDefaultSprintBoards, sprintsParameterKey } from '../utils/sprints-parameter';

import {
    getBlankReportDefinition,
    getDefinition,
    getPivotState,
    updateDefinition,
    usePivotStore,
    usePivotStoreApi,
    type PivotStore,
} from './pivot-store';
import { isSprintsParameterValue } from './report-parameters';

export interface SelectedItem {
    item?: PivotFieldConfig;
    itemPath?: string;
    isRow?: boolean;
    level?: number;
}

export function useSelectedItem(): SelectedItem {
    const { itemPath, level } = usePivotStore(({ selectedItem }) => selectedItem);
    const item = usePivotStore(({ definition }) => (itemPath ? (getPathValue(definition, itemPath) as PivotFieldConfig | undefined) : undefined));

    if (!item || !itemPath) {
        return {};
    }

    const isRow = !item.colGroup && !level;

    return { item, itemPath, isRow, level };
}

export function useUpdateSelectedItem() {
    const store = usePivotStoreApi();
    const itemPath = usePivotStore(({ selectedItem }) => selectedItem.itemPath);

    return useCallback(
        (item: PivotFieldConfig) => {
            if (itemPath) {
                const { fields } = setPathValue(getDefinition(store), itemPath, item) as PivotReportDefinition;
                updateDefinition(store, { fields });
            }
        },
        [store, itemPath],
    );
}

export function updateJQL(store: PivotStore, jql: string) {
    updateDefinition(store, { jql });
}

export function updateDataSourceType(store: PivotStore, dataSourceType: PivotDataSourceType) {
    const { sprintBoards } = getDefinition(store);

    if (dataSourceType === sprintDataSource && !sprintBoards.length) {
        updateDefinition(store, { dataSourceType, sprintBoards: getDefaultSprintBoards() });
    } else {
        updateDefinition(store, { dataSourceType });
    }
}

export function updateSprintBoards(store: PivotStore, boards: AgileBoard[]) {
    const { sprintBoards, sprintSelection } = getDefinition(store);

    updateDefinition(store, { sprintBoards: boards, sprintSelection: syncBoardSelection(sprintBoards, sprintSelection, boards) });
}

export function updateSprintSelection(store: PivotStore, sprintSelection: SprintSelectionMap) {
    updateDefinition(store, { sprintSelection });
}

export function updateSprintsParameter(store: PivotStore, sprintsParameter?: SprintsParameterConfig) {
    updateDefinition(store, { sprintsParameter });
}

export function updateColumnWidths(store: PivotStore, columnWidths: Record<string, number> | undefined) {
    updateDefinition(store, { columnWidths });
}

export function getGroupItem(item: PivotFieldConfig) {
    const { id, key, name, schema } = item;

    return { id, key, name, schema };
}

export function getQueryFields(fields: PivotFieldConfig[], fieldsMap: Record<string, boolean> = {}, derivedKeys?: Set<string>) {
    mapFieldsList(fieldsMap, fields, derivedKeys);

    return Object.keys(fieldsMap);
}

/**
 * Returns undefined when none of the selected sprints are available, as no issues can match such a selection.
 */
export async function getIssueSearchJql(store: PivotStore): Promise<string | undefined> {
    const { definition, parameters } = getPivotState(store);
    const { dataSourceType, jql, sprintSelection, sprintsParameter } = definition;
    const userJql = applyJqlParameters(jql?.trim() || '', parameters);

    if (dataSourceType !== sprintDataSource) {
        return userJql;
    }

    const sprintsValue = parameters[sprintsParameterKey]?.value;
    const selection = sprintsParameter ? (isSprintsParameterValue(sprintsValue) ? sprintsValue.selection : {}) : sprintSelection;
    const sprintJql = await getSprintFilterJql(selection);
    if (!sprintJql) {
        return undefined;
    }

    const orderBy = getOrderByClause(userJql);
    const filterJql = joinJql([sprintJql, stripOrderBy(userJql)]);

    return orderBy ? `${filterJql} ${orderBy}` : filterJql;
}

export function normalizeReportDefinition({ parameters: _, ...report }: PivotReportDefinition & { parameters?: unknown }): PivotReportDefinition {
    const sprintBoards = toAgileBoards(report.sprintBoards);
    const sprintSelection = report.sprintSelection && typeof report.sprintSelection === 'object' ? report.sprintSelection : {};

    return {
        ...getBlankReportDefinition(),
        ...report,
        dataSourceType: report.dataSourceType === sprintDataSource ? sprintDataSource : jqlDataSource,
        jql: typeof report.jql === 'string' ? report.jql : '',
        sprintBoards,
        sprintSelection: cleanSprintSelection(sprintSelection, sprintBoards),
        sprintsParameter: normalizeSprintsParameter(report.sprintsParameter),
        columnWidths: report.columnWidths && typeof report.columnWidths === 'object' ? report.columnWidths : undefined,
        fields: Array.isArray(report.fields) ? report.fields.map(normalizeField) : [],
    };
}

function normalizeSprintsParameter(value: unknown): SprintsParameterConfig | undefined {
    if (!value || typeof value !== 'object') {
        return undefined;
    }

    const range = Number((value as SprintsParameterConfig).range);

    return { range: Number.isInteger(range) && range > customSprintRange ? range : 0 };
}

/**
 * Dates are restored from string as the report definitions imported from file or synced from other storages contain dates serialized as string
 */
function normalizeField(field: PivotFieldConfig): PivotFieldConfig {
    const { subItems } = field;
    const dateRange = normalizeDateRange(field.dateRange);

    return {
        ...field,
        ...(dateRange && { dateRange }),
        ...(Array.isArray(subItems) && { subItems: subItems.map(normalizeField) }),
    };
}

function mapFieldsList(fieldsMap: Record<string, boolean>, items?: PivotFieldConfig[], derivedKeys?: Set<string>) {
    if (!items) {
        return;
    }

    items.forEach((f) => {
        if (f.key) {
            getQueryFieldsForKey(f.key, f.schema?.derived).forEach((key) => (fieldsMap[key] = true));

            if (f.schema?.derived) {
                derivedKeys?.add(f.key);
            }
        }

        if (f.filterField) {
            getQueryFieldsForKey(f.filterField, true).forEach((key) => (fieldsMap[key] = true));
            derivedKeys?.add(f.filterField);
        }

        mapFieldsList(fieldsMap, f.subItems, derivedKeys);
    });
}

function setPathValue(obj: any, path: string, value: any) {
    if (!path && !obj) {
        return value;
    }
    obj = obj || {};

    const result = Array.isArray(obj) ? [...obj] : { ...obj };

    if (path.includes('.')) {
        const idx = path.indexOf('.');
        const root = path.substring(0, idx);
        const sub = path.substring(idx + 1);

        result[root] = setPathValue(obj[root], sub, value);
    } else {
        result[path] = value;
    }

    return result;
}
