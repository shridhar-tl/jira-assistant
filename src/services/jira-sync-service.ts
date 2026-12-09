import { onLocalDataChange } from '@/common/local-data-change';
import { ApiUrls } from '@/constants/api-urls';

import { UUID } from '@utils/uuid';

import { type AppSetting, type SavedFilter, SettingsCategory } from '@types';

import type AjaxService from './ajax-service';
import { inject } from './injector';
import type MessageService from './message-service';
import type SessionService from './session-service';
import type StorageService from './storage-service';

export interface JiraSyncState {
    enabled: boolean;
    optedOut?: boolean;
    consentedOn?: number;
    lastSync?: number;
    lastProbe?: number;
    rev?: string;
    base?: Record<string, [localTs: number, remoteTs: number]>;
    error?: string;
}

export interface JiraSyncResult {
    pulled: number;
    pushed: boolean;
}

type SyncMode = 'startup' | 'auto' | 'manual' | 'enable';

interface SyncItem {
    ts: number;
    value: unknown;
}

type SyncItems = Record<string, SyncItem>;

interface LocalItem extends SyncItem {
    reportId?: number;
}

interface SyncManifest {
    about: string;
    version: number;
    rev: string;
    updated: number;
    consentedOn: number;
    chunks: number;
}

interface SyncChunk {
    rev: string;
    index: number;
    part: string;
}

interface MergeResult {
    remote: SyncItems;
    remoteChanged: boolean;
    localPuts: Record<string, SyncItem>;
    localDeletes: string[];
    base: NonNullable<JiraSyncState['base']>;
}

interface HttpError {
    status?: number;
}

type ReportRecord = SavedFilter & { uniqueId?: string };

const manifestKey = 'jira-assistant.sync';
const stateSettingName = 'jiraSync';
const syncVersion = 1;
const maxPropertyBytes = 32000;
const maxChunkChars = 30000;
const maxChunks = 64;
const seededSettingTs = 2;
const maxWriteAttempts = 3;
const probeInterval = 24 * 60 * 60 * 1000;
const remoteCheckInterval = 5 * 60 * 1000;
const focusCheckInterval = 60 * 1000;
const changeDebounce = 3000;
const startupTimeout = 6000;
const staleWriteAge = 2 * 60 * 1000;
const settingPrefix = 'setting:';
const reportPrefix = 'report:';

// Credentials and values that only make sense on the device where they were created
const localOnlySettings = new Set([
    'dataStore',
    'OLBT',
    'OLRT',
    'JOAT',
    'JOART',
    'JiraCloudId',
    'hasGoogleCredentials',
    'hasOutlookCredentials',
]);

// Guards against credentials stored in future under settings that are not listed above
const credentialNamePattern = /token|secret|password|passwd|pwd|credential|apikey/i;

const manifestAbout =
    'Settings of Jira Assistant stored by this user to keep them in sync across devices. No credentials are stored. ' +
    'Remove them from Jira Assistant > Settings > Advanced.';

const textEncoder = new TextEncoder();

let listenersAttached = false;

const currentService = () => inject('JiraSyncService').$jiraSync;

const chunkKey = (index: number) => `${manifestKey}.data.${index}`;
const settingKey = (category: AppSetting['category'], name: string) => `${settingPrefix}${category}:${name}`;
const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;

function splitIntoChunks(text: string, rev: string): SyncChunk[] {
    const chunks: SyncChunk[] = [];
    let start = 0;

    while (start < text.length) {
        let end = Math.min(start + maxChunkChars, text.length);
        while (
            textEncoder.encode(JSON.stringify({ rev, index: chunks.length, part: text.substring(start, end) })).length > maxPropertyBytes
        ) {
            end = start + Math.floor((end - start) * 0.75);
        }
        if (end < text.length && isHighSurrogate(text.charCodeAt(end - 1))) {
            end--;
        }
        chunks.push({ rev, index: chunks.length, part: text.substring(start, end) });
        start = end;
    }

    return chunks;
}

/**
 * Three way merge of every item using the state of the last successful sync as base:
 * - Changed only on one side: the change is taken.
 * - Changed on both sides: the latest change wins. Defaults seeded on installation never win. Remote wins a tie.
 * - Changed on one side and deleted on the other: the change wins over the deletion.
 * Without a base (first sync of a device) every item is treated as changed on both sides.
 */
function mergeItems(local: Record<string, LocalItem>, remote: SyncItems, base: NonNullable<JiraSyncState['base']>): MergeResult {
    const result: MergeResult = { remote: {}, remoteChanged: false, localPuts: {}, localDeletes: [], base: {} };
    const keys = new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(base)]);

    for (const key of keys) {
        const loc = local[key];
        const rem = remote[key];
        const prev = base[key];
        const localChanged = loc ? !prev || loc.ts !== prev[0] : !!prev;
        const remoteChanged = rem ? !prev || rem.ts !== prev[1] : !!prev;

        if (loc && rem && localChanged && remoteChanged && JSON.stringify(loc.value) === JSON.stringify(rem.value)) {
            result.remote[key] = rem;
            result.base[key] = [loc.ts, rem.ts];
            continue;
        }

        let useLocal = !remoteChanged;
        if (remoteChanged && localChanged) {
            useLocal = loc && rem ? (loc.ts > seededSettingTs ? loc.ts : 0) > rem.ts : !!loc;
        }

        if (useLocal) {
            if (loc) {
                const ts = localChanged || !prev ? loc.ts : prev[1];
                result.remote[key] = { ts, value: loc.value };
                result.base[key] = [loc.ts, ts];
            }
            result.remoteChanged ||= localChanged;
        } else if (rem) {
            result.remote[key] = rem;
            result.localPuts[key] = rem;
            result.base[key] = [rem.ts, rem.ts];
        } else if (loc) {
            result.localDeletes.push(key);
        }
    }

    return result;
}

function getUniqueName(name: string, usedNames: Set<string>): string {
    let uniqueName = name;
    for (let index = 2; usedNames.has(uniqueName.toLowerCase()); index++) {
        uniqueName = `${name} (${index})`;
    }
    return uniqueName;
}

function getErrorMessage(err: unknown): string {
    if (err instanceof Error) {
        return err.message;
    }

    const { status } = (err || {}) as HttpError;
    switch (status) {
        case 0:
            return 'Unable to connect to Jira.';
        case 401:
        case 403:
            return 'Jira denied access to store settings in your user profile.';
        case 404:
        case 405:
            return 'This version of Jira does not support storing settings in user profile. Jira 7.0 or later is required.';
        default:
            return `Unable to sync settings with Jira${status ? ` (status ${status})` : ''}.`;
    }
}

export default class JiraSyncService {
    static dependencies = ['StorageService', 'AjaxService', 'SessionService', 'MessageService'];

    private $storage: StorageService;
    private $ajax: AjaxService;
    private $session: SessionService;
    private $message: MessageService;
    private queue: Promise<unknown> = Promise.resolve();
    private autoQueued = false;
    private startupInBackground = false;
    private lastRun = 0;
    private changeTimer?: ReturnType<typeof setTimeout>;

    constructor($storage: StorageService, $ajax: AjaxService, $session: SessionService, $message: MessageService) {
        this.$storage = $storage;
        this.$ajax = $ajax;
        this.$session = $session;
        this.$message = $message;
    }

    async getState(userId: number): Promise<JiraSyncState> {
        const setting = await this.$storage.getSetting(userId, SettingsCategory.System, stateSettingName);
        return (setting?.value as JiraSyncState | undefined) ?? { enabled: false };
    }

    private saveState(userId: number, value: JiraSyncState): Promise<void> {
        return this.$storage.addOrUpdateSetting({ userId, category: SettingsCategory.System, name: stateSettingName, value });
    }

    /** Syncs the current instance before its settings are loaded. Continues in background if Jira is slow to respond. */
    async syncOnStartup(): Promise<void> {
        let completed = false;
        const task = this.enqueue('startup')
            .catch(() => undefined)
            .finally(() => (completed = true));

        await Promise.race([task, new Promise<void>((resolve) => setTimeout(resolve, startupTimeout))]);
        this.startupInBackground = !completed;
    }

    /** Keeps syncing while the app is open. Listeners are attached once and always use the current instance of the service. */
    start(): void {
        if (listenersAttached) {
            return;
        }
        listenersAttached = true;

        onLocalDataChange(() => currentService().scheduleSync());

        setInterval(() => {
            if (document.visibilityState === 'visible') {
                currentService().syncInBackground();
            }
        }, remoteCheckInterval);

        document.addEventListener('visibilitychange', () => currentService().onVisibilityChange());
    }

    private scheduleSync(): void {
        clearTimeout(this.changeTimer);
        this.changeTimer = setTimeout(() => this.syncInBackground(), changeDebounce);
    }

    private onVisibilityChange(): void {
        if (document.visibilityState === 'hidden' && this.changeTimer) {
            clearTimeout(this.changeTimer);
            this.syncInBackground();
        } else if (document.visibilityState === 'visible' && Date.now() - this.lastRun > focusCheckInterval) {
            this.syncInBackground();
        }
    }

    async syncNow(): Promise<JiraSyncResult | undefined> {
        try {
            return await this.enqueue('manual');
        } catch (err) {
            throw new Error(getErrorMessage(err), { cause: err });
        }
    }

    async enable(userId: number): Promise<JiraSyncResult | undefined> {
        if (userId !== this.$session.userId) {
            await this.saveState(userId, { enabled: true, consentedOn: Date.now() });
            return undefined;
        }

        try {
            return await this.enqueue('enable');
        } catch (err) {
            const error = getErrorMessage(err);
            await this.saveState(userId, { ...(await this.getState(userId)), enabled: false, error });
            throw new Error(error, { cause: err });
        }
    }

    async disable(userId: number, deleteFromJira: boolean): Promise<void> {
        try {
            await this.queueTask(async () => {
                if (deleteFromJira && userId === this.$session.userId) {
                    await this.deleteRemote();
                }
                await this.saveState(userId, { enabled: false, optedOut: true });
            });
        } catch (err) {
            throw new Error(getErrorMessage(err), { cause: err });
        }
    }

    private syncInBackground(): void {
        this.changeTimer = undefined;
        if (this.autoQueued) {
            return;
        }
        this.autoQueued = true;
        this.enqueue('auto').catch(() => undefined);
    }

    private queueTask<T>(task: () => Promise<T>): Promise<T> {
        const run = this.queue.then(task, task);
        this.queue = run.catch(() => undefined);
        return run;
    }

    private enqueue(mode: SyncMode): Promise<JiraSyncResult | undefined> {
        return this.queueTask(async () => {
            if (mode === 'auto') {
                this.autoQueued = false;
            }
            this.lastRun = Date.now();

            const { userId, CurrentUser } = this.$session;
            if (!userId || !CurrentUser.jiraUser) {
                return undefined;
            }

            try {
                return await this.sync(userId, mode);
            } catch (err) {
                console.warn('JA: Unable to sync settings with Jira', err);
                const state = await this.getState(userId);
                if (state.enabled && mode !== 'enable') {
                    await this.saveState(userId, { ...state, error: getErrorMessage(err) });
                }
                throw err;
            }
        });
    }

    private async sync(userId: number, mode: SyncMode): Promise<JiraSyncResult | undefined> {
        let state = await this.getState(userId);
        let manifest: SyncManifest | undefined;
        let joined = false;

        if (mode === 'enable') {
            state = { enabled: true, consentedOn: Date.now() };
        } else if (!state.enabled) {
            if (state.optedOut || (state.lastProbe && Date.now() - state.lastProbe < probeInterval)) {
                return undefined;
            }

            await this.saveState(userId, { ...state, lastProbe: Date.now() });
            manifest = await this.getProperty<SyncManifest>(manifestKey);
            if (!manifest) {
                return undefined;
            }

            state = { enabled: true, consentedOn: manifest.consentedOn };
            joined = true;
        }

        for (let attempt = 1; ; attempt++) {
            if (!joined || attempt > 1) {
                manifest = await this.getProperty<SyncManifest>(manifestKey);
            }

            if (!manifest && state.rev) {
                await this.saveState(userId, { enabled: false, lastProbe: Date.now() });
                this.$message.warning(
                    'Settings sync was turned off from another device and the settings stored in Jira were removed. Settings on this device are retained.',
                    'Settings sync',
                );
                return undefined;
            }

            const local = await this.collectLocal(userId);
            const base = state.rev ? (state.base ?? {}) : {};
            let remote: SyncItems = {};

            if (manifest && manifest.rev === state.rev) {
                remote = Object.fromEntries(Object.entries(base).map(([key, [, ts]]) => [key, { ts, value: undefined }]));
            } else if (manifest) {
                const remoteItems = await this.readRemote(manifest);
                // Another device may be writing now, so it is retried by next sync. Only a device that synced earlier can repair
                // settings that stay unreadable, so that a device syncing for the first time never overwrites other devices.
                if (!remoteItems && (!state.rev || Date.now() - manifest.updated < staleWriteAge)) {
                    await this.saveState(userId, state);
                    return undefined;
                }
                remote = remoteItems ?? Object.fromEntries(Object.entries(base).map(([key, [, ts]]) => [key, { ts, value: undefined }]));
            }

            const merged = mergeItems(local, remote, base);

            if (manifest && merged.remoteChanged && attempt < maxWriteAttempts) {
                const latest = await this.getProperty<SyncManifest>(manifestKey);
                if (latest?.rev !== manifest.rev) {
                    continue;
                }
            }

            const renamedKeys = await this.applyLocal(userId, local, merged);
            let rev = manifest?.rev;

            if (!manifest || merged.remoteChanged) {
                const consentedOn = state.consentedOn ?? manifest?.consentedOn ?? Date.now();
                rev = await this.writeRemote(merged.remote, manifest?.chunks ?? 0, consentedOn);
            }

            renamedKeys.forEach((key) => (merged.base[key][0] = 0));
            const pulled = Object.keys(merged.localPuts).length + merged.localDeletes.length;

            await this.saveState(userId, { ...state, rev, base: merged.base, lastSync: Date.now(), error: undefined });

            if (joined) {
                this.$message.success(
                    `Settings sync is on for your Jira account. ${pulled ? 'Settings from your other devices are applied on this device.' : 'Settings of this device are now stored in Jira.'}`,
                    'Settings sync',
                );
            } else if (pulled && (mode === 'auto' || (mode === 'startup' && this.startupInBackground))) {
                this.$message.info('Settings were updated from another device. Refresh the page to see the changes.', 'Settings sync');
            }

            if (renamedKeys.length) {
                this.syncInBackground();
            }

            return { pulled, pushed: !manifest || merged.remoteChanged };
        }
    }

    private async collectLocal(userId: number): Promise<Record<string, LocalItem>> {
        const [settings, reports] = await Promise.all([
            this.$storage.filterSettings({ userId }),
            this.$storage.getReportsByUserId(userId) as Promise<ReportRecord[]>,
        ]);
        const items: Record<string, LocalItem> = {};

        for (const { category, name, value, _ts } of settings) {
            if (
                category !== SettingsCategory.System &&
                !localOnlySettings.has(name) &&
                !credentialNamePattern.test(name) &&
                value !== undefined &&
                value !== null
            ) {
                items[settingKey(category, name)] = { ts: _ts ?? 0, value };
            }
        }

        const withoutId = reports.filter((r) => !r.uniqueId);
        withoutId.forEach((r) => (r.uniqueId = UUID.generate()));
        await Promise.all(withoutId.map((r) => this.$storage.addOrUpdateReport(r)));

        for (const report of reports) {
            const { id, createdBy: _createdBy, _ts, ...value } = report;
            items[`${reportPrefix}${report.uniqueId}`] = { ts: _ts ?? 0, value, reportId: id };
        }

        return items;
    }

    /** Applies the changes pulled from Jira and returns the keys of reports renamed to avoid duplicate names. */
    private async applyLocal(userId: number, local: Record<string, LocalItem>, merged: MergeResult): Promise<string[]> {
        const settingsToPut: AppSetting[] = [];
        const reportIdsToDelete: number[] = [];
        const renamedKeys: string[] = [];
        const appliedReports: Record<number, string> = {};

        for (const key of merged.localDeletes) {
            if (key.startsWith(settingPrefix)) {
                const [category, name] = splitSettingKey(key);
                await this.$storage.deleteSetting(userId, category, name);
            } else {
                const { reportId } = local[key];
                if (reportId) {
                    reportIdsToDelete.push(reportId);
                }
            }
        }

        if (reportIdsToDelete.length) {
            await this.$storage.deleteReportsWithIds(reportIdsToDelete);
        }

        const usedNames = new Set(
            Object.entries(local)
                .filter(([key]) => key.startsWith(reportPrefix) && !merged.localPuts[key] && !merged.localDeletes.includes(key))
                .map(([, item]) => String((item.value as ReportRecord).queryName).toLowerCase()),
        );

        for (const [key, { ts, value }] of Object.entries(merged.localPuts)) {
            if (key.startsWith(settingPrefix)) {
                const [category, name] = splitSettingKey(key);
                settingsToPut.push({ userId, category: category, name, value, _ts: ts });
                continue;
            }

            const report = { ...(value as ReportRecord), id: local[key]?.reportId, createdBy: userId, _ts: ts };
            if (!report.id) {
                delete report.id;
            }
            const queryName = getUniqueName(report.queryName, usedNames);
            usedNames.add(queryName.toLowerCase());

            const renamed = queryName !== report.queryName;
            report.queryName = queryName;
            const id = await this.$storage.addOrUpdateReport(report, renamed);
            if (renamed) {
                renamedKeys.push(key);
            } else {
                appliedReports[id] = key;
            }
        }

        if (settingsToPut.length) {
            await this.$storage.bulkPutSettings(settingsToPut, false);
        }

        // Older versions of extension do not retain the timestamp of the report. So the stored timestamp is used as base.
        const appliedIds = Object.keys(appliedReports).map(Number);
        if (appliedIds.length) {
            const stored = await this.$storage.getReportsWithIds(appliedIds);
            stored.forEach((r) => (merged.base[appliedReports[r.id!]][0] = r._ts ?? 0));
        }

        return renamedKeys;
    }

    private async readRemote(manifest: SyncManifest): Promise<SyncItems | undefined> {
        const chunks = await Promise.all(
            Array.from({ length: manifest.chunks }, (_, index) => this.getProperty<SyncChunk>(chunkKey(index))),
        );
        if (chunks.some((chunk) => chunk?.rev !== manifest.rev)) {
            return undefined;
        }
        return JSON.parse(chunks.map((chunk) => chunk!.part).join('')) as SyncItems;
    }

    private async writeRemote(items: SyncItems, previousChunks: number, consentedOn: number): Promise<string> {
        const rev = UUID.generate();
        const chunks = splitIntoChunks(JSON.stringify(items), rev);
        if (chunks.length > maxChunks) {
            throw new Error('Settings are too large to be stored in Jira.');
        }

        for (const chunk of chunks) {
            await this.putProperty(chunkKey(chunk.index), chunk);
        }

        const manifest: SyncManifest = {
            about: manifestAbout,
            version: syncVersion,
            rev,
            updated: Date.now(),
            consentedOn,
            chunks: chunks.length,
        };
        await this.putProperty(manifestKey, manifest);

        for (let index = chunks.length; index < previousChunks; index++) {
            await this.deleteProperty(chunkKey(index));
        }

        return rev;
    }

    private async deleteRemote(): Promise<void> {
        const manifest = await this.getProperty<SyncManifest>(manifestKey);
        if (!manifest) {
            return;
        }

        await this.deleteProperty(manifestKey);
        for (let index = 0; index < manifest.chunks; index++) {
            await this.deleteProperty(chunkKey(index));
        }
    }

    private propertyUrl(key: string): string {
        const { isAtlasCloud, jiraUser } = this.$session.CurrentUser;
        const userQuery = isAtlasCloud
            ? `accountId=${encodeURIComponent(jiraUser.accountId)}`
            : jiraUser.key
              ? `userKey=${encodeURIComponent(jiraUser.key)}`
              : `username=${encodeURIComponent(jiraUser.name)}`;

        return this.$ajax.prepareUrl(ApiUrls.userProperty, [encodeURIComponent(key), userQuery]);
    }

    private async getProperty<T>(key: string): Promise<T | undefined> {
        try {
            const result = await this.$ajax.handler(this.$ajax.execute<{ value?: T }>('GET', this.propertyUrl(key)), true);
            return result?.value;
        } catch (err) {
            if ((err as HttpError).status === 404) {
                return undefined;
            }
            throw err;
        }
    }

    private putProperty(key: string, value: object): Promise<unknown> {
        return this.$ajax.handler(this.$ajax.execute('PUT', this.propertyUrl(key), value), true);
    }

    private async deleteProperty(key: string): Promise<void> {
        try {
            await this.$ajax.handler(this.$ajax.execute('DELETE', this.propertyUrl(key)), true);
        } catch (err) {
            if ((err as HttpError).status !== 404) {
                throw err;
            }
        }
    }
}

function splitSettingKey(key: string): [category: AppSetting['category'], name: string] {
    const rest = key.substring(settingPrefix.length);
    const separator = rest.indexOf(':');
    return [rest.substring(0, separator) as AppSetting['category'], rest.substring(separator + 1)];
}
