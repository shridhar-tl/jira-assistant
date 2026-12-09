import { getSelectedBoardIds } from '@components/shared/sprint-selector';

import { getUserName } from '@utils/helpers';

import type { UserGroup } from '@types';

import type {
    ParameterOption,
    ReportParameter,
    ReportParameterDefinition,
    ReportParameters,
    ReportParameterValue,
    SprintsParameterValue,
} from '../types';
import { normalizeDateRange } from '../utils/date-range';
import { getInitialSprintsValue, sprintsParameterType } from '../utils/sprints-parameter';

import { getPivotState, type PivotStore } from './pivot-store';

export function setParameterValue(store: PivotStore, paramKey: string, value?: ReportParameterValue) {
    const { parameters } = getPivotState(store);
    const param = parameters[paramKey];

    if (!param) {
        return;
    }

    store.setState({ parameters: { ...parameters, [paramKey]: { ...param, value } } });
}

export function syncReportParameters(store: PivotStore, definitions: Record<string, ReportParameterDefinition>): boolean {
    const { parameters: current, savedParameterValues } = getPivotState(store);
    const parameters: ReportParameters = {};
    let hasMissingValues = false;

    Object.values(definitions).forEach((definition) => {
        const paramKey = definition.name.toLowerCase();
        const existing = current[paramKey];
        const param: ReportParameter =
            existing && isSameDefinition(existing, definition)
                ? existing
                : { ...definition, value: restoreParameterValue(definition, savedParameterValues[paramKey]) ?? getInitialValue(definition) };

        if (isEmptyParameterValue(param.value)) {
            hasMissingValues = true;
        }

        parameters[paramKey] = param;
    });

    store.setState({ parameters });

    return hasMissingValues;
}

export function getParameterValues(parameters: ReportParameters): Record<string, ReportParameterValue> {
    return Object.fromEntries(
        Object.entries(parameters)
            .filter(([, { value }]) => !isEmptyParameterValue(value))
            .map(([paramKey, { value }]) => [paramKey, value as ReportParameterValue]),
    );
}

/**
 * Values kept outside of the report, like in the settings of a dashboard gadget, have their dates serialized as string
 */
function restoreParameterValue({ type }: ReportParameterDefinition, value?: ReportParameterValue): ReportParameterValue | undefined {
    if (isEmptyParameterValue(value)) {
        return undefined;
    }

    if (type === 'daterange') {
        return normalizeDateRange(value);
    }

    if (type === 'date' || type === 'datetime') {
        const date = new Date(value as string | Date);

        return Number.isNaN(date.getTime()) ? undefined : date;
    }

    return value;
}

const definitionProps: (keyof ReportParameterDefinition)[] = ['type', 'isArray', 'fieldKey', 'itemType', 'customType', 'jqlField', 'sprintRange'];

function getInitialValue(definition: ReportParameterDefinition): ReportParameterValue | undefined {
    return definition.type === sprintsParameterType ? getInitialSprintsValue(definition.sprintRange) : undefined;
}

function isSameDefinition(param: ReportParameterDefinition, definition: ReportParameterDefinition) {
    return definitionProps.every((prop) => param[prop] === definition[prop]);
}

const numberParameterTypes = ['number', 'timespent', 'size'];

export function isNumberParameter(param?: ReportParameterDefinition) {
    return !!param && (numberParameterTypes.includes(param.type) || numberParameterTypes.includes(param.itemType || ''));
}

export function isEmptyParameterValue(value?: ReportParameterValue) {
    if (isSprintsParameterValue(value)) {
        return !getSelectedBoardIds(value.selection).length;
    }

    if (Array.isArray(value) && value.every(isUserGroup)) {
        return !getGroupMembers(value).length;
    }

    return value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);
}

export function isParameterOption(value: unknown): value is ParameterOption {
    return typeof value === 'object' && value !== null && 'value' in value && 'label' in value;
}

export function isSprintsParameterValue(value: unknown): value is SprintsParameterValue {
    return typeof value === 'object' && value !== null && Array.isArray((value as SprintsParameterValue).boards) && 'selection' in value;
}

export function isUserGroup(value: unknown): value is UserGroup {
    return typeof value === 'object' && value !== null && 'name' in value && Array.isArray((value as UserGroup).users);
}

export function getGroupMembers(groups: UserGroup[]): string[] {
    const members = groups.flatMap(({ users }) => users.map((user) => getUserName(user)).filter((name): name is string => !!name));

    return [...new Set(members)];
}

export function getParameterFilterValue(param?: ReportParameter): unknown {
    const value = param?.value;

    if (!Array.isArray(value)) {
        return value;
    }

    const values = (value as (string | ParameterOption | UserGroup)[]).flatMap((item) => {
        if (isUserGroup(item)) {
            return getGroupMembers([item]);
        }

        return isParameterOption(item) ? [item.value] : [item];
    });

    if (isNumberParameter(param)) {
        return values.map(Number).filter((v) => !Number.isNaN(v));
    }

    return param?.isArray ? values : values[0];
}
