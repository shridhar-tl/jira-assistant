import { create, createStoreContext, type Store } from '@components/store';

import { jqlDataSource, type PivotReportDefinition, type ReportData, type ReportParameters, type ReportParameterValue } from '../types';

export interface ReportOutputState {
    showParameters: boolean;
    isFetching: boolean;
    isLoadingReport: boolean;
    reportData?: ReportData;
    reportErrors?: string[];
}

export interface SelectedItemState {
    itemPath: string | null;
    level: number;
}

export interface PivotReportState extends ReportOutputState {
    definition: PivotReportDefinition;
    parameters: ReportParameters;
    savedParameterValues: Record<string, ReportParameterValue>;
    selectedItem: SelectedItemState;
    fieldSearchText: string;
    isSaveDialogOpen: boolean;
}

export interface PivotStoreInit {
    savedParameterValues?: Record<string, ReportParameterValue>;
}

export type PivotStore = Store<PivotReportState>;

const emptyReportOutput: ReportOutputState = {
    showParameters: false,
    isFetching: false,
    isLoadingReport: false,
    reportData: undefined,
    reportErrors: undefined,
};

export function getBlankReportDefinition(): PivotReportDefinition {
    return {
        queryName: 'New Report',
        reportType: 'pivot',
        dataSourceType: jqlDataSource,
        jql: '',
        sprintBoards: [],
        sprintSelection: {},
        fields: [],
    };
}

const pivotStoreContext = createStoreContext<PivotReportState, PivotStoreInit | undefined>(
    (init) =>
        create<PivotReportState>(
            () => ({
                ...emptyReportOutput,
                definition: getBlankReportDefinition(),
                parameters: {},
                savedParameterValues: init?.savedParameterValues ?? {},
                selectedItem: { itemPath: null, level: 0 },
                fieldSearchText: '',
                isSaveDialogOpen: false,
            }),
            [],
            { cloneState: false },
        ),
    'PivotReportStore',
);

export const PivotStoreProvider = pivotStoreContext.Provider;
export const usePivotStore = pivotStoreContext.useStore;
export const usePivotStoreApi = pivotStoreContext.useStoreApi;

/**
 * Updates of the store are applied in a batch, so the state is read along with the pending updates
 */
export function getPivotState(store: PivotStore): PivotReportState {
    return store.getState(true);
}

export function getDefinition(store: PivotStore): PivotReportDefinition {
    return getPivotState(store).definition;
}

export function setDefinition(store: PivotStore, definition: PivotReportDefinition) {
    store.setState({ definition });
}

export function updateDefinition(store: PivotStore, changes: Partial<PivotReportDefinition>) {
    store.setState(({ definition }) => ({ definition: { ...definition, ...changes } }));
}

/**
 * Replaces the whole output of the report, so that the values not passed are cleared
 */
export function setReportOutput(store: PivotStore, output: Partial<ReportOutputState>) {
    store.setState({ ...emptyReportOutput, ...output });
}

export function selectItem(store: PivotStore, itemPath?: string | null, level = 0) {
    store.setState({ selectedItem: { itemPath: itemPath || null, level } });
}

export function setFieldSearchText(store: PivotStore, fieldSearchText: string) {
    store.setState({ fieldSearchText });
}

export function toggleParameters(store: PivotStore) {
    store.setState(({ showParameters }) => ({ showParameters: !showParameters }));
}

export function openSaveDialog(store: PivotStore) {
    store.setState({ isSaveDialogOpen: true });
}

export function closeSaveDialog(store: PivotStore) {
    store.setState({ isSaveDialogOpen: false });
}
