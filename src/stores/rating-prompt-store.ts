import { addDays, format } from 'date-fns';

import { appVersionNo, isAppBuild, isPluginBuild, isQuickView, isWebBuild } from '@/constants/build-info';
import { SystemUserId } from '@/constants/common';
import { SettingsCategory } from '@/constants/settings';
import { ATLASSIAN_MARKETPLACE_REVIEW_URL, RatingUrls } from '@/constants/urls';
import config from '@/customize';
import { BROWSER_NAME, type BrowserName } from '@/utils/browsers';

import { inject } from '@services/injector';

import { create, createHook } from '@components/store';
import { broadcastChannelTransport, persistMiddleware, syncMiddleware, type AsyncStorageAdapter } from '@components/store-middlewares';

export type RatingStatus = 'pending' | 'rated' | 'never';

export interface RatingProgress {
    status: RatingStatus;
    firstUsedOn: number;
    successCount: number;
    activeDays: string[];
    nextPromptOn: number;
    lastVersion: string;
}

interface RatingPromptState extends RatingProgress {
    isVisible: boolean;
    isSuppressed: boolean;
}

interface StoredEnvelope {
    __v?: number;
    state?: Partial<RatingProgress>;
}

const settingName = 'ratingPrompt';
const minDaysBeforeFirstPrompt = 7;
const remindAfterDays = 14;
const minSuccessCount = 10;
const minActiveDays = 3;
const promptDelayMs = 2000;
const progressFields: Array<keyof RatingProgress> = ['status', 'firstUsedOn', 'successCount', 'activeDays', 'nextPromptOn', 'lastVersion'];

const storeNames: Record<BrowserName, string> = {
    chrome: 'Chrome Web Store',
    edge: 'Edge Add-ons',
    firefox: 'Firefox Add-ons',
    opera: 'Opera Add-ons',
};

export const ratingTarget = isPluginBuild
    ? { name: 'Atlassian Marketplace', url: ATLASSIAN_MARKETPLACE_REVIEW_URL }
    : { name: storeNames[BROWSER_NAME], url: RatingUrls[BROWSER_NAME] };

let markStorageReady: () => void = () => undefined;
const storageReady = new Promise<void>((resolve) => (markStorageReady = resolve));

const isFinal = (status?: RatingStatus) => status === 'rated' || status === 'never';

async function readStoredEnvelope(): Promise<StoredEnvelope | undefined> {
    const { $storage } = inject('StorageService');
    return (await $storage.getSetting(SystemUserId, SettingsCategory.System, settingName))?.value;
}

/** Kept as an app-wide system setting, so it is shared by the web app and the extension and is not part of the settings sync. */
const settingStorage: AsyncStorageAdapter = {
    getItem: async () => {
        await storageReady;
        const stored = await readStoredEnvelope();
        return stored ? JSON.stringify(stored) : null;
    },
    setItem: async (_, value) => {
        await storageReady;
        const next = JSON.parse(value) as StoredEnvelope;
        const storedStatus = (await readStoredEnvelope())?.state?.status;
        if (next.state && isFinal(storedStatus)) {
            next.state.status = storedStatus;
        }
        const { $storage } = inject('StorageService');
        await $storage.addOrUpdateSetting({ userId: SystemUserId, category: SettingsCategory.System, name: settingName, value: next });
    },
    removeItem: async () => {
        await storageReady;
        const { $storage } = inject('StorageService');
        await $storage.deleteSetting(SystemUserId, SettingsCategory.System, settingName);
    },
};

function isSupported(): boolean {
    return config.features.common.ratingPrompt && !isAppBuild && !isQuickView && (!isWebBuild || localStorage.getItem('authType') === '1');
}

function pickProgress(state: RatingProgress): Partial<RatingProgress> {
    return Object.fromEntries(progressFields.map((key) => [key, state[key]]));
}

function resolveRemoteProgress(local: RatingPromptState, remote: Partial<RatingProgress>): Partial<RatingPromptState> {
    const status = local.status !== 'pending' ? local.status : (remote.status ?? local.status);
    const isVisible = local.isVisible && status === 'pending' && (remote.nextPromptOn ?? local.nextPromptOn) <= Date.now();
    return { ...remote, status, isVisible };
}

const ratingStore = create<RatingPromptState>(
    () => ({
        status: 'pending',
        firstUsedOn: 0,
        successCount: 0,
        activeDays: [],
        nextPromptOn: 0,
        lastVersion: '',
        isVisible: false,
        isSuppressed: false,
    }),
    [
        persistMiddleware<RatingPromptState>({ key: settingName, storage: settingStorage, include: progressFields, onHydrate: startSession }),
        syncMiddleware<RatingPromptState>({
            transport: () => broadcastChannelTransport(settingName),
            filter: pickProgress,
            resolve: resolveRemoteProgress,
        }),
    ],
);

export const useRatingPrompt = createHook(ratingStore);

let promptTimer: ReturnType<typeof setTimeout> | undefined;

function isEligible(state: RatingPromptState): boolean {
    return (
        state.status === 'pending' &&
        !state.isSuppressed &&
        !!state.firstUsedOn &&
        Date.now() >= state.nextPromptOn &&
        state.successCount >= minSuccessCount &&
        state.activeDays.length >= minActiveDays
    );
}

async function revealPrompt() {
    if (!isEligible(ratingStore.getState(true)) || document.querySelector('[role="dialog"]')) {
        return;
    }

    const storedStatus = (await readStoredEnvelope())?.state?.status;
    if (isFinal(storedStatus)) {
        ratingStore.setState({ status: storedStatus });
    } else if (isEligible(ratingStore.getState(true))) {
        ratingStore.setState({ isVisible: true });
    }
}

function showWhenReady() {
    clearTimeout(promptTimer);
    promptTimer = setTimeout(() => revealPrompt().catch((err) => console.error('Unable to show the rating request:', err)), promptDelayMs);
}

/** The first session after an update never prompts, as new issues surface there. */
function startSession({ firstUsedOn, lastVersion }: RatingPromptState) {
    const now = new Date();
    ratingStore.setState((state) => ({
        lastVersion: appVersionNo,
        isSuppressed: state.isSuppressed || (!!lastVersion && lastVersion !== appVersionNo),
        ...(!firstUsedOn && { firstUsedOn: now.getTime(), nextPromptOn: addDays(now, minDaysBeforeFirstPrompt).getTime() }),
    }));
}

/** Called once the user is authenticated and the services are registered. */
export function initRatingPrompt(): void {
    if (isSupported()) {
        markStorageReady();
    }
}

export function recordRatingSuccess(): void {
    const state = ratingStore.getState(true);
    if (!isSupported() || !state.firstUsedOn || state.status !== 'pending') {
        return;
    }

    const today = format(new Date(), 'yyyy-MM-dd');
    ratingStore.setState({
        successCount: state.successCount + 1,
        activeDays: state.activeDays.includes(today) ? state.activeDays : [...state.activeDays, today].slice(-minActiveDays),
    });

    if (isEligible(ratingStore.getState(true))) {
        showWhenReady();
    }
}

/** Any failure faced by the user in this session suppresses the prompt until the app is opened again. */
export function recordRatingIssue(): void {
    if (!isSupported()) {
        return;
    }

    clearTimeout(promptTimer);
    ratingStore.setState({ isSuppressed: true, isVisible: false });
}

export function markAsRated(): void {
    ratingStore.setState({ status: 'rated', isVisible: false });
}

export function remindLater(): void {
    ratingStore.setState({
        isVisible: false,
        successCount: 0,
        activeDays: [],
        nextPromptOn: addDays(new Date(), remindAfterDays).getTime(),
    });
}

export function neverAskRating(): void {
    ratingStore.setState({ status: 'never', isVisible: false });
}
