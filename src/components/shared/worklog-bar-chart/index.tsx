import { useEffect, useState } from 'react';

import { differenceInCalendarDays, format } from 'date-fns';

import { BarChart, type BarChartDatum, type BarChartSeries } from '@components';

import { getRandomColor, prepareDateRange } from '../../../jcloud/utils';
import { inject } from '../../../services';
import { groupBy } from '../../../utils/array-utils';

interface DateRange {
    fromDate?: Date | string;
    toDate?: Date | string;
}

interface GadgetSettings {
    dateRange?: DateRange;
}

interface GadgetProps {
    lastUpdated?: Date;
    setLoader?: (loading: boolean) => void;
    settings: GadgetSettings;
}

interface WorklogEntry {
    ticketNo: string;
    dateStarted: Date | string;
    totalMins: number;
}

interface WorklogChart {
    data: BarChartDatum[];
    series: BarChartSeries[];
    tickLabels: string[];
}

const formatHours = (value: number) => `${value.toFixed(2)} hours`;

function WorklogBarChart({ lastUpdated, setLoader, settings: { dateRange } }: GadgetProps) {
    const [chart, setChart] = useState<WorklogChart | null>(null);

    useEffect(() => {
        if (dateRange?.fromDate) {
            setLoader?.(true);
            const preparedRange = prepareDateRange(dateRange as { fromDate: string | Date; toDate: string | Date });
            getWorklogChartData(preparedRange)
                .then(setChart)
                .finally(() => setLoader?.(false));
        }
    }, [dateRange, lastUpdated]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!dateRange?.fromDate) {
        return (
            <div className="flex items-center justify-center h-full py-10 px-4">
                <div className="text-center text-(--text-secondary)">
                    <i className="fa fa-bar-chart text-4xl mb-3 opacity-30 block" />
                    <p className="text-base font-medium">Date range not configured</p>
                    <p className="text-sm mt-1 opacity-75">Configure a date range to visualize worklog data</p>
                </div>
            </div>
        );
    }

    if (!chart) {
        return (
            <div className="flex items-center justify-center h-full py-10 px-4">
                <div className="text-center text-(--text-secondary)">
                    <i className="fa fa-bar-chart text-4xl mb-3 opacity-30 block" />
                    <p className="text-base font-medium">No worklog data available</p>
                    <p className="text-sm mt-1 opacity-75">No worklogs found for the selected date range</p>
                </div>
            </div>
        );
    }

    return (
        <div className="relative flex h-full min-h-[280px] flex-col p-3">
            <BarChart
                className="flex-1"
                data={chart.data}
                series={chart.series}
                mode="stacked"
                height="fill"
                barRadius={3}
                legendPosition="bottom"
                categoryAxisLabel="Date"
                valueAxisLabel="Hours spent"
                formatCategory={(_, index) => chart.tickLabels[index]}
                formatValue={formatHours}
                animationDuration={400}
                ariaLabel="Hours logged per day by issue"
            />
        </div>
    );
}

async function getWorklogChartData(dateRange: { fromDate: Date; toDate: Date }): Promise<WorklogChart | null> {
    const { $utils, $userutils, $worklog } = inject('UtilsService', 'UserUtilsService', 'WorklogService');
    const { fromDate, toDate } = dateRange;

    const worklogs: WorklogEntry[] = await $worklog.getWorklogs(dateRange);
    if (!worklogs.length) {
        return null;
    }

    const dates: Date[] = $utils.getDateArray(fromDate, toDate);
    const isSameMonth = dates[0].getMonth() === dates[dates.length - 1].getMonth();
    const tickLabels = dates.map((d, i) => (isSameMonth || (i !== 0 && d.getDate() !== 1) ? String(d.getDate()) : format(d, 'MMM d')));

    const grouped = groupBy(worklogs, (w) => w.ticketNo);
    const minutesByTicket = new Map<string, number[]>();
    grouped.forEach(({ key, values }) => {
        const minutes: number[] = [];
        values.forEach((cur) => {
            const dateStarted = cur.dateStarted instanceof Date ? cur.dateStarted : new Date(cur.dateStarted);
            const days = differenceInCalendarDays(dateStarted, fromDate);
            minutes[days] = (minutes[days] || 0) + cur.totalMins;
        });
        minutesByTicket.set(key, minutes);
    });

    const series: BarChartSeries[] = grouped.map(({ key }) => ({ key, label: key, color: getRandomColor(), opacity: 0.8 }));
    const data: BarChartDatum[] = dates.map((date, index) => ({
        key: format(date, 'yyyy-MM-dd'),
        label: $userutils.formatDate(date),
        values: Object.fromEntries(
            grouped.map(({ key }) => {
                const minutes = minutesByTicket.get(key)![index];
                return [key, minutes ? parseFloat((minutes / 60).toFixed(2)) : null];
            }),
        ),
    }));

    return { data, series, tickLabels };
}

export default WorklogBarChart;
