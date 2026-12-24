import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { loadHeatmapSchedule } from '@/pages/planning/shared/heatmap-schedule';
import { recordRatingIssue, recordRatingSuccess } from '@/stores/rating-prompt-store';

import { inject } from '@services';

import { loadHeatmapDataset } from './data-loader';
import { getCalendarRange, resolveDateRange } from './date-range';
import { buildHeatmapModel } from './load-calculator';
import { getDataSettingsKey, isScopeConfigured } from './settings';
import type { HeatmapDataset, HeatmapDateRange, HeatmapModel, HeatmapRangeMode, HeatmapSchedule, WorkloadHeatmapSettings } from './types';

interface RangeNavigation {
    mode: HeatmapRangeMode;
    offset: number;
}

interface RangeState {
    range: HeatmapDateRange;
    warning?: string;
}

export interface WorkloadHeatmapState {
    model: HeatmapModel | null;
    range: HeatmapDateRange | null;
    rangeWarning?: string;
    offset: number;
    canNavigate: boolean;
    isLoading: boolean;
    error: string | null;
    isConfigured: boolean;
    setOffset: (offset: number) => void;
    reload: () => void;
}

const pendingSprintKey = 'pending';

function getRangeInputKey({ rangeMode, board, sprintId }: WorkloadHeatmapSettings, offset: number): string {
    return rangeMode === 'sprint' ? `sprint:${board?.id}:${sprintId ?? ''}` : `${rangeMode}:${offset}`;
}

/**
 * Issues are filtered by the sprint only after the sprint to be shown is resolved.
 * An empty key means the issues are not filtered by any sprint.
 */
function getSprintFilterKey(settings: WorkloadHeatmapSettings, rangeState: RangeState | null): string {
    if (settings.rangeMode !== 'sprint' || !settings.sprintIssuesOnly) {
        return '';
    }
    if (!rangeState) {
        return pendingSprintKey;
    }
    return String(rangeState.range.sprintId ?? '');
}

const loadErrorMessage = 'Unable to fetch the issues from Jira. Verify the configured JQL and user groups and try again.';

function getCapacityPerDay(): number {
    const { $session } = inject('SessionService');
    const maxHours = $session.CurrentUser?.maxHours;
    return (maxHours && maxHours > 0 ? maxHours : 8) * 3600;
}

export default function useWorkloadHeatmap(settings: WorkloadHeatmapSettings): WorkloadHeatmapState {
    const [dataset, setDataset] = useState<HeatmapDataset | null>(null);
    const [rangeState, setRangeState] = useState<RangeState | null>(null);
    const [navigation, setNavigation] = useState<RangeNavigation>({ mode: settings.rangeMode, offset: 0 });
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [reloadVersion, setReloadVersion] = useState(0);
    const [schedule, setSchedule] = useState<HeatmapSchedule | null>(null);

    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    const requestIdRef = useRef(0);
    const rangeInputKeyRef = useRef<string | null>(null);

    const isConfigured = isScopeConfigured(settings);
    const dataKey = getDataSettingsKey(settings);
    const offset = navigation.mode === settings.rangeMode ? navigation.offset : 0;
    const rangeInputKey = getRangeInputKey(settings, offset);
    const sprintFilterKey = getSprintFilterKey(settings, rangeState);

    useEffect(() => {
        if (!isScopeConfigured(settingsRef.current)) {
            ++requestIdRef.current;
            setDataset(null);
            setIsLoading(false);
            return;
        }

        const requestId = ++requestIdRef.current;
        setIsLoading(true);
        setError(null);

        if (sprintFilterKey === pendingSprintKey) {
            return;
        }

        loadHeatmapDataset(settingsRef.current, sprintFilterKey ? Number(sprintFilterKey) : null)
            .then((result) => {
                if (requestId === requestIdRef.current) {
                    setDataset(result);
                    recordRatingSuccess();
                }
            })
            .catch((err: unknown) => {
                console.error('Failed to load workload heatmap data:', err);
                recordRatingIssue();
                if (requestId === requestIdRef.current) {
                    setDataset(null);
                    setError(loadErrorMessage);
                }
            })
            .finally(() => {
                if (requestId === requestIdRef.current) {
                    setIsLoading(false);
                }
            });
    }, [dataKey, sprintFilterKey, reloadVersion]);

    useEffect(() => {
        let cancelled = false;
        const { rangeMode, board, sprintId } = settingsRef.current;

        if (rangeInputKeyRef.current !== rangeInputKey) {
            rangeInputKeyRef.current = rangeInputKey;
            if (getSprintFilterKey(settingsRef.current, null)) {
                setRangeState(null);
            }
        }

        resolveDateRange(rangeMode, board, sprintId, offset)
            .then((result) => {
                if (!cancelled) {
                    setRangeState(result);
                }
            })
            .catch((err: unknown) => {
                console.error('Failed to resolve workload heatmap date range:', err);
                if (!cancelled) {
                    setRangeState({ range: getCalendarRange('week', 0) });
                }
            });

        return () => {
            cancelled = true;
        };
    }, [rangeInputKey, offset, reloadVersion]);

    const scheduleBoardId = settings.rangeMode === 'sprint' ? settings.board?.id || null : null;
    const scheduleRange = rangeState?.range;
    useEffect(() => {
        if (!scheduleBoardId || !dataset || !scheduleRange) {
            setSchedule(null);
            return;
        }
        let cancelled = false;
        const users = [...new Map(dataset.groups.flatMap((g) => g.users).map((u) => [u.id, u])).values()];
        loadHeatmapSchedule(scheduleBoardId, users, scheduleRange.fromDate, scheduleRange.toDate)
            .then((result) => !cancelled && setSchedule(result))
            .catch((err: unknown) => {
                console.error('Failed to load the people schedule of the board:', err);
                if (!cancelled) {
                    setSchedule(null);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [scheduleBoardId, dataset, scheduleRange?.fromDate.getTime(), scheduleRange?.toDate.getTime()]);

    const model = useMemo(() => {
        if (!dataset || !rangeState) {
            return null;
        }
        // The people schedule of a board has its own holidays
        const isHoliday = schedule ? undefined : inject('HolidayService').$holiday.isCalendarHoliday;
        return buildHeatmapModel(dataset, settings, rangeState.range, getCapacityPerDay(), new Date(), schedule || undefined, isHoliday);
    }, [dataset, rangeState, settings, schedule]);

    const setOffset = useCallback(
        (value: number) => setNavigation({ mode: settingsRef.current.rangeMode, offset: Math.max(0, value) }),
        [],
    );

    const reload = useCallback(() => setReloadVersion((v) => v + 1), []);

    return {
        model,
        range: rangeState?.range || null,
        rangeWarning: rangeState?.warning,
        offset,
        canNavigate: settings.rangeMode !== 'sprint',
        isLoading,
        error,
        isConfigured,
        setOffset,
        reload,
    };
}
