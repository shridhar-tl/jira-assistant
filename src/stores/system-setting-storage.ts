import { SystemUserId } from '@/constants/common';
import { SettingsCategory } from '@/constants/settings';

import { inject } from '@services/injector';

import type { AsyncStorageAdapter } from '@components/store-middlewares';

interface StoredEnvelope<T> {
    __v?: number;
    state?: Partial<T>;
}

export interface SystemSettingStorage<T> {
    storage: AsyncStorageAdapter;
    markReady: () => void;
    readState: () => Promise<Partial<T> | undefined>;
}

/**
 * Persists a store as an app-wide system setting, so it is shared by the web app and the extension and is not part of the settings sync.
 * Nothing is read or written before markReady is called, as the services are registered only after the user is authenticated.
 */
export function createSystemSettingStorage<T>(
    settingName: string,
    beforeSave?: (next: Partial<T>, stored: Partial<T> | undefined) => Partial<T>,
): SystemSettingStorage<T> {
    let markReady: () => void = () => undefined;
    const ready = new Promise<void>((resolve) => (markReady = resolve));

    async function readEnvelope(): Promise<StoredEnvelope<T> | undefined> {
        const { $storage } = inject('StorageService');
        return (await $storage.getSetting(SystemUserId, SettingsCategory.System, settingName))?.value;
    }

    const storage: AsyncStorageAdapter = {
        getItem: async () => {
            await ready;
            const stored = await readEnvelope();
            return stored ? JSON.stringify(stored) : null;
        },
        setItem: async (_, value) => {
            await ready;
            const next = JSON.parse(value) as StoredEnvelope<T>;
            if (next.state && beforeSave) {
                next.state = beforeSave(next.state, (await readEnvelope())?.state);
            }
            const { $storage } = inject('StorageService');
            await $storage.addOrUpdateSetting({ userId: SystemUserId, category: SettingsCategory.System, name: settingName, value: next });
        },
        removeItem: async () => {
            await ready;
            const { $storage } = inject('StorageService');
            await $storage.deleteSetting(SystemUserId, SettingsCategory.System, settingName);
        },
    };

    return {
        storage,
        markReady: () => markReady(),
        readState: async () => (await readEnvelope())?.state,
    };
}
