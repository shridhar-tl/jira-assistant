import { useMemo, useState } from 'react';

import { LineChart, type LineChartSeries, SelectButton } from '@components';

import { orderBy } from '@utils';

import { type EstimateUnit, type EstimateUnitKind, estimateUnits, type SprintWithEstimateUnit } from './estimate-unit';

const series: LineChartSeries[] = [
    { key: 'estimated', label: 'Estimated', color: '#f1c40f' },
    { key: 'completed', label: 'Completed', color: '#27ae61' },
    { key: 'incomplete', label: 'Not completed', color: '#e84c3d' },
    { key: 'total', label: 'Total', color: '#8f44ad' },
    { key: 'added', label: 'Added to sprint', color: '#9a8d2f' },
    { key: 'removed', label: 'Removed from sprint', color: '#949fb1' },
];

interface VelocityChartProps {
    sprintDetails: any[];
}

function getUnitsInUse(sprintDetails: SprintWithEstimateUnit[]): EstimateUnit[] {
    const counts = new Map<EstimateUnitKind, number>();
    sprintDetails.forEach((sprint) => counts.set(sprint.estimateUnit.kind, (counts.get(sprint.estimateUnit.kind) || 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([kind]) => estimateUnits[kind]);
}

function VelocityChart({ sprintDetails }: VelocityChartProps) {
    const unitsInUse = useMemo(() => getUnitsInUse(sprintDetails), [sprintDetails]);
    const [selectedKind, setSelectedKind] = useState<EstimateUnitKind | undefined>(undefined);
    const unit = unitsInUse.find((u) => u.kind === selectedKind) ?? unitsInUse[0] ?? estimateUnits.points;
    const unitOptions = useMemo(() => unitsInUse.map((u) => ({ label: u.label, value: u.kind })), [unitsInUse]);

    const chartData = useMemo(
        () =>
            orderBy(
                sprintDetails.filter((sprint: SprintWithEstimateUnit) => sprint.estimateUnit.kind === unit.kind),
                (sprint: any) => sprint.sprint.id,
            ).map((sprint: any) => ({
                key: String(sprint.sprint.id),
                x: sprint.sprint.name,
                values: {
                    estimated: sprint.estimateIssuesSP || 0,
                    completed: sprint.completedSP || 0,
                    incomplete: sprint.incompletedSP || 0,
                    total: sprint.totalIssuesSP || 0,
                    added: sprint.addedSP || 0,
                    removed: sprint.removedSP || 0,
                },
            })),
        [sprintDetails, unit],
    );

    return (
        <div className="p-4">
            {unitsInUse.length > 1 && (
                <div className="flex flex-wrap items-center gap-3 mb-3 text-sm text-secondary">
                    <span>The selected sprints are estimated in different units. Showing sprints estimated in:</span>
                    <SelectButton
                        items={unitOptions}
                        value={unit.kind}
                        onChange={(e) => setSelectedKind(e.value as EstimateUnitKind)}
                        variant="segmented"
                        size="sm"
                        required
                    />
                </div>
            )}
            <div className="relative h-[calc(100vh-240px)] min-h-[400px]">
                <LineChart
                    data={chartData}
                    series={series}
                    height="fill"
                    curve="smooth"
                    area
                    areaFill="solid"
                    areaOpacity={0.29}
                    includeZero
                    yAxisLabel={unit.label}
                    animate={false}
                    ariaLabel="Sprint velocity"
                />
            </div>
        </div>
    );
}

export default VelocityChart;
