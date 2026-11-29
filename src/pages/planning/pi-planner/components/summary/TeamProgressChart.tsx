import { useMemo } from 'react';

import { BarChart, type BarChartDatum, type BarChartSeries } from '@components';

import { formatNumber } from '../../../shared/format';
import type { TeamProgress } from '../../pi-summary-model';

import { seriesColors } from './chart-theme';

interface TeamProgressChartProps {
    teams: TeamProgress[];
    elapsedPercent: number;
}

const series: BarChartSeries[] = [
    { key: 'done', label: 'Done', color: seriesColors.done },
    { key: 'inProgress', label: 'In progress', color: seriesColors.inProgress },
    { key: 'todo', label: 'To do', color: seriesColors.todo },
];

/** Each team's scope split into done, in progress and to do, as a share of the team's own scope so teams estimating differently compare. */
export default function TeamProgressChart({ teams, elapsedPercent }: TeamProgressChartProps) {
    const data = useMemo<BarChartDatum[]>(
        () => teams.map((t) => ({ key: String(t.boardId), label: t.name, values: { done: t.done, inProgress: t.inProgress, todo: t.todo } })),
        [teams],
    );
    const referenceLines = useMemo(() => [{ value: elapsedPercent, label: `Time gone ${elapsedPercent}%`, dashed: true }], [elapsedPercent]);

    return (
        <BarChart
            data={data}
            series={series}
            orientation="horizontal"
            mode="percent"
            barSize={36}
            maxBarSize={18}
            stackGap={2}
            referenceLines={referenceLines}
            tooltipShowTotal={false}
            formatValue={(value, info) => `${formatNumber(value)} ${info && teams[info.datumIndex].unit === 'hours' ? 'h' : 'pts'}`}
            animate={false}
            ariaLabel="Progress by team"
        />
    );
}
