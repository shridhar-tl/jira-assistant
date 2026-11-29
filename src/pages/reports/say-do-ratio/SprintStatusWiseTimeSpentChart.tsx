import { useMemo } from 'react';

import { replaceRepeatedWords } from '@/utils/helpers';

import { BarChart, type BarChartDatum, type BarChartSeries } from '@components';

import type { BoardData } from './types';

interface SprintStatusWiseTimeSpentChartProps {
    board: BoardData;
}

const defaultLineColors = [
    'rgba(255, 99, 132, 1)',
    'rgba(54, 162, 235, 1)',
    'rgb(105, 0, 251)',
    'rgba(75, 192, 192, 1)',
    'rgba(123, 12, 55, 1)',
    'rgba(255, 159, 64, 1)',
    'rgba(34, 33, 219, 1)',
    'rgba(25, 100, 229, 1)',
];

const cycleTimeKey = '__cycleTime';

const formatDays = (value: number) => `${parseFloat(value.toFixed(2))} days`;

function SprintStatusWiseTimeSpentChart({ board }: SprintStatusWiseTimeSpentChartProps) {
    const { data, series, shortenedLabels, minY, maxY } = useMemo(() => {
        const { sprintList, boardColumnsOrder } = board;
        const availableSprints = sprintList.filter((s) => !!s);

        const statusList = availableSprints
            .flatMap((s) => Object.keys(s.statusWiseTimeSpent))
            .filter((value, index, self) => self.indexOf(value) === index)
            .sort((a, b) => (boardColumnsOrder[a] ?? 10) - (boardColumnsOrder[b] ?? 10));

        const series: BarChartSeries[] = [
            { key: cycleTimeKey, label: 'Cycle Time', color: '#FFD700' },
            ...statusList.map(
                (status, i): BarChartSeries => ({
                    key: status,
                    label: status,
                    type: 'line',
                    axis: 'secondary',
                    curve: 'smooth',
                    color: defaultLineColors[i % defaultLineColors.length],
                }),
            ),
        ];

        const data: BarChartDatum[] = availableSprints.map((s) => ({
            key: String(s.id),
            label: s.name,
            values: { [cycleTimeKey]: s.averageCycleTime, ...Object.fromEntries(statusList.map((status) => [status, s.statusWiseTimeSpent[status] || 0])) },
        }));

        let minY = 2,
            maxY = 4;
        for (const s of availableSprints) {
            for (const status of statusList) {
                const val = s.statusWiseTimeSpent[status] || 0;
                minY = Math.min(minY, val);
                maxY = Math.max(maxY, val);
            }
        }
        if (minY <= 1) {
            minY = -1;
        } else if (minY <= 2) {
            minY = 0;
        } else {
            minY -= 1;
        }

        return { data, series, shortenedLabels: replaceRepeatedWords(availableSprints.map((s) => s.name)), minY, maxY };
    }, [board]);

    return (
        <div className="mb-4">
            <div className="exportable-image flex flex-col" style={{ height: '350px' }}>
                <div className="mb-2 text-center">
                    <div className="text-base font-semibold text-(--text-primary)">{board.name}</div>
                    <div className="text-xs text-(--text-secondary)">Status Wise Time Spent</div>
                </div>
                <BarChart
                    className="flex-1"
                    data={data}
                    series={series}
                    height="fill"
                    secondaryMin={minY}
                    secondaryMax={maxY + 1}
                    valueAxisLabel="Cycle Time (Days)"
                    secondaryAxisLabel="Time Spent (days)"
                    legendPosition="bottom"
                    formatValue={formatDays}
                    formatCategory={shortenedLabels.length > 4 ? (_, index) => shortenedLabels[index] : undefined}
                    ariaLabel={`Status wise time spent of ${board.name}`}
                />
            </div>
        </div>
    );
}

export default SprintStatusWiseTimeSpentChart;
