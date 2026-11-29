import { useMemo } from 'react';

import { LineChart, type LineChartDatum, type LineChartSeries } from '@components';

import { formatMeasure } from '../../pi-progress';
import type { BurnUp } from '../../pi-summary-model';

import { seriesColors } from './chart-theme';

interface BurnUpChartProps {
    burnUp: BurnUp;
}

const measureLabels = { points: 'Story points', hours: 'Hours', count: 'Stories' };

const series: LineChartSeries[] = [
    { key: 'scope', label: 'Scope', color: seriesColors.scope, lineStyle: 'dashed', marker: 'none' },
    { key: 'planned', label: 'Planned to finish', color: seriesColors.inProgress, markerSize: 4 },
    { key: 'done', label: 'Finished', color: seriesColors.done, area: true, areaOpacity: 0.13, markerSize: 5 },
];

/** Scope, the work planned to be finished by each iteration and the work actually finished: the gap between the last two is the slip. */
export default function BurnUpChart({ burnUp }: BurnUpChartProps) {
    const data = useMemo<LineChartDatum[]>(
        () => burnUp.labels.map((label, i) => ({ x: label, values: { scope: burnUp.scope[i], planned: burnUp.planned[i], done: burnUp.done[i] } })),
        [burnUp],
    );

    return (
        <div className="relative h-64 w-full sm:h-72">
            <LineChart
                areaFill="solid"
                data={data}
                series={series}
                height="fill"
                markers="always"
                includeZero
                yAxisLabel={measureLabels[burnUp.measure]}
                formatValue={(value) => formatMeasure(value, burnUp.measure)}
                animate={false}
                ariaLabel="Burn-up of the plan"
            />
        </div>
    );
}
