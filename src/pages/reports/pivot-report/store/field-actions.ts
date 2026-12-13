import type { PivotFieldConfig } from '../types';

import { getGroupItem } from './pivot-config';
import { getDefinition, selectItem, updateDefinition, type PivotStore } from './pivot-store';

export function addField(store: PivotStore, item: PivotFieldConfig, index: number) {
    const fields = [...getDefinition(store).fields];
    fields.splice(index, 0, getGroupItem(item) as PivotFieldConfig);

    updateDefinition(store, { fields });
}

export function removeField(store: PivotStore, index: number) {
    const fields = [...getDefinition(store).fields];
    fields.splice(index, 1);

    updateDefinition(store, { fields });
    selectItem(store);
}

export function updateField(store: PivotStore, row: PivotFieldConfig, index: number) {
    const fields = [...getDefinition(store).fields];
    fields[index] = row;

    updateDefinition(store, { fields });
}

export function setFields(store: PivotStore, fields: PivotFieldConfig[]) {
    updateDefinition(store, { fields });
}
