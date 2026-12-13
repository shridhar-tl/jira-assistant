import { isQuickView } from '@/constants/build-info';
import { EventCategory } from '@/constants/settings';
import config from '@/customize';
import type { UtilswareProduct } from '@/types/utilsware';
import { fetchUtilswareProducts } from '@/utils/utilsware-feed';

import { inject } from '@services/injector';

import { create, createHook } from '@components/store';
import { broadcastChannelTransport, persistMiddleware, syncMiddleware } from '@components/store-middlewares';

import { createSystemSettingStorage } from './system-setting-storage';

export type MoreToolsStatus = 'pending' | 'seen';
export type MoreToolsLoadState = 'idle' | 'loading' | 'loaded' | 'failed';
export type MoreToolsOpenSource = 'sidebar' | 'callout';

interface MoreToolsProgress {
    status: MoreToolsStatus;
}

interface MoreToolsState extends MoreToolsProgress {
    isHydrated: boolean;
    isOpen: boolean;
    isCalloutVisible: boolean;
    loadState: MoreToolsLoadState;
    products: UtilswareProduct[];
}

const settingName = 'moreTools';
const calloutDelayMs = 4000;
const calloutRetryMs = 5000;

export const isMoreToolsSupported = config.features.header.moreTools && !isQuickView;

const settingStorage = createSystemSettingStorage<MoreToolsProgress>(settingName, (next, stored) =>
    stored?.status === 'seen' ? { ...next, status: 'seen' } : next,
);

const moreToolsStore = create<MoreToolsState>(
    () => ({
        status: 'pending',
        isHydrated: false,
        isOpen: false,
        isCalloutVisible: false,
        loadState: 'idle',
        products: [],
    }),
    [
        persistMiddleware<MoreToolsState>({
            key: settingName,
            storage: settingStorage.storage,
            include: ['status'],
            onHydrate: startHighlight,
        }),
        syncMiddleware<MoreToolsState>({
            transport: () => broadcastChannelTransport(settingName),
            filter: ({ status }) => ({ status }),
            resolve: (local, remote) => {
                const status = local.status === 'seen' ? 'seen' : (remote.status ?? local.status);
                return { status, isCalloutVisible: local.isCalloutVisible && status === 'pending' };
            },
        }),
    ],
);

export const useMoreTools = createHook(moreToolsStore);

export const useMoreToolsHighlight = () => useMoreTools((state) => state.isHydrated && state.status === 'pending');

let calloutTimer: ReturnType<typeof setTimeout> | undefined;

function startHighlight({ status }: MoreToolsState) {
    moreToolsStore.setState({ isHydrated: true });
    if (status === 'pending') {
        scheduleCallout(calloutDelayMs);
    }
}

function scheduleCallout(delay: number) {
    clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => {
        const { status, isOpen } = moreToolsStore.getState(true);
        if (status !== 'pending' || isOpen) {
            return;
        }
        if (document.querySelector('[role="dialog"]')) {
            scheduleCallout(calloutRetryMs);
            return;
        }
        moreToolsStore.setState({ isCalloutVisible: true });
        loadMoreToolsProducts();
    }, delay);
}

export function trackMoreToolsEvent(event: string, label?: string): void {
    const { $analytics } = inject('AnalyticsService');
    $analytics.trackEvent(event, EventCategory.HeaderActions, label);
}

/** Called once the user is authenticated and the services are registered. */
export function initMoreTools(): void {
    if (isMoreToolsSupported) {
        settingStorage.markReady();
    }
}

export function loadMoreToolsProducts(): void {
    const { loadState } = moreToolsStore.getState(true);
    if (loadState === 'loading' || loadState === 'loaded') {
        return;
    }

    moreToolsStore.setState({ loadState: 'loading' });
    fetchUtilswareProducts().then(
        (products) => moreToolsStore.setState({ products, loadState: 'loaded' }),
        (err) => {
            console.error('Unable to load the tools from utilsware.com:', err);
            moreToolsStore.setState({ loadState: 'failed' });
        },
    );
}

export function openMoreTools(source: MoreToolsOpenSource): void {
    clearTimeout(calloutTimer);
    moreToolsStore.setState({ isOpen: true, isCalloutVisible: false, status: 'seen' });
    trackMoreToolsEvent('More tools: Opened', source);
    loadMoreToolsProducts();
}

export function closeMoreTools(): void {
    moreToolsStore.setState({ isOpen: false });
}

export function dismissMoreToolsHighlight(): void {
    clearTimeout(calloutTimer);
    moreToolsStore.setState({ isCalloutVisible: false, status: 'seen' });
    trackMoreToolsEvent('More tools: Highlight dismissed');
}
