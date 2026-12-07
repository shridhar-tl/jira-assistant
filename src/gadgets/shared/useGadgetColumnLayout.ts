import { useCallback, type RefObject } from 'react';

import type { TableColumnLayout } from '../../components/shared/ScrollableTable';

import type { BaseGadgetProps } from './types';

interface GadgetSettingsAccess {
    settingsRef: RefObject<Record<string, any>>;
    saveSettings: () => void;
}

export interface GadgetColumnLayout {
    columnLayout: TableColumnLayout | undefined;
    onColumnLayoutChange: (layout: TableColumnLayout) => void;
}

const settingName = 'columnLayout';

export function useGadgetColumnLayout({ settings }: BaseGadgetProps, { settingsRef, saveSettings }: GadgetSettingsAccess): GadgetColumnLayout {
    const onColumnLayoutChange = useCallback(
        (layout: TableColumnLayout) => {
            settingsRef.current[settingName] = layout;
            saveSettings();
        },
        [settingsRef, saveSettings],
    );

    return { columnLayout: settings?.[settingName], onColumnLayoutChange };
}
