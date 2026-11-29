import type { BarChartDatum, BarChartSeries } from '@components';

export interface ProjectItem {
    name: string;
    key: string;
    id: number | string;
}

export interface DateRange {
    fromDate?: Date;
    toDate?: Date;
}

export interface FlatWorklogData {
    key: string;
    projectName: string;
    projectKey: string;
    parentkey?: string;
    estimate: number;
    author: string;
    worklog: {
        date: Date;
        yyyyMMdd: number;
        timespent: number;
    };
}

export interface ChartState {
    data: BarChartDatum[];
    series: BarChartSeries[];
}
