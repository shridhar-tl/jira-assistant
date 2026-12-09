import { useCallback } from 'react';

import { useNavigate } from 'react-router';

import { inject } from '@services';

import SaveReportDialog from '@dialogs/SaveReportDialog';

import { closeSaveDialog, usePivotStore, usePivotStoreApi } from '../store/pivot-store';
import { getReportPath, saveReportAs } from '../utils/common';

export default function SaveReportPrompt() {
    const navigate = useNavigate();
    const store = usePivotStoreApi();
    const isOpen = usePivotStore(({ isSaveDialogOpen }) => isSaveDialogOpen);
    const hasId = usePivotStore(({ definition }) => !!definition.id);
    const isSample = usePivotStore(({ definition: { id, sampleId } }) => !id && !!sampleId);
    const queryName = usePivotStore(({ definition }) => definition.queryName);
    const hideDialog = useCallback(() => closeSaveDialog(store), [store]);

    const save = useCallback(
        async (name: string, copy?: boolean) => {
            try {
                const result = await saveReportAs(store, name, copy);
                closeSaveDialog(store);

                if (result) {
                    const { id, createdBy } = result;
                    navigate(getReportPath(createdBy, id), { state: { keepEditing: !isSample } });
                }
            } catch (err) {
                const { $message } = inject('MessageService');
                $message.error((err as { message?: string })?.message || 'Unable to save the report', 'Save failed');
            }
        },
        [store, navigate, isSample],
    );

    if (!isOpen) {
        return null;
    }

    return <SaveReportDialog queryName={hasId || isSample ? queryName : ''} allowCopy={hasId} onHide={hideDialog} onChange={save} />;
}
