import { useMemo } from 'react';

import { replaceRepeatedWords } from '@/utils/helpers';

import { LineChart, type LineChartDatum, type LineChartPointInfo, type LineChartSeries } from '@components';

import type { BoardData } from './types';

interface SayDoRatioChartProps {
    board: BoardData;
}

const series: LineChartSeries[] = [
    { key: 'velocity', label: 'Velocity', color: '#4169E1', lineStyle: 'dashed' },
    { key: 'committed', label: 'Committed', color: '#FF6347' },
    { key: 'completed', label: 'Completed', color: '#228B22' },
    { key: 'sayDoRatio', label: 'Say Do Ratio', color: '#c4a6ff', axis: 'secondary', area: true, areaOpacity: 0.2 },
];

const formatValue = (value: number, info?: LineChartPointInfo) => `${parseFloat(value.toFixed(2))} ${info?.series.axis === 'secondary' ? '%' : 'points'}`;

function SayDoRatioChart({ board }: SayDoRatioChartProps) {
    const { data, shortenedLabels, minY, maxY } = useMemo(() => {
        const availableSprints = board.sprintList.filter((s) => !!s);
        const data: LineChartDatum[] = availableSprints.map((s) => ({
            key: String(s.id),
            x: s.name,
            values: { velocity: s.velocity, committed: s.committedStoryPoints, completed: s.completedStoryPoints, sayDoRatio: s.sayDoRatio },
        }));

        let minY = 7,
            maxY = 7;
        for (const s of availableSprints) {
            for (const val of [s.velocity, s.committedStoryPoints, s.completedStoryPoints]) {
                if (val === undefined) continue;
                minY = Math.min(minY, val);
                maxY = Math.max(maxY, val);
            }
        }
        minY = minY <= 2 ? 0 : minY - 1;

        return { data, shortenedLabels: replaceRepeatedWords(availableSprints.map((s) => s.name)), minY, maxY };
    }, [board]);

    return (
        <div className="mb-4">
            <div className="exportable-image flex flex-col" style={{ height: '350px' }}>
                <div className="mb-2 text-center">
                    <div className="text-base font-semibold text-(--text-primary)">{board.name}</div>
                    <div className="text-xs text-(--text-secondary)">Velocity: {board.velocity ?? '(Unavailable)'}</div>
                </div>
                <LineChart
                    areaFill="solid"
                    className="flex-1"
                    data={data}
                    series={series}
                    height="fill"
                    curve="smooth"
                    min={minY}
                    max={maxY + 2}
                    secondaryMin={0}
                    secondaryMax={100}
                    yAxisLabel="Story Points"
                    secondaryAxisLabel="Say Do Ratio (%)"
                    legendPosition="bottom"
                    formatValue={formatValue}
                    formatXTick={shortenedLabels.length > 4 ? (index) => shortenedLabels[index] : undefined}
                    ariaLabel={`Say do ratio of ${board.name}`}
                />
            </div>
        </div>
    );
}

export default SayDoRatioChart;
