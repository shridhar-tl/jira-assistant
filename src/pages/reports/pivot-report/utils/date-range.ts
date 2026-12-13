import type { DateSelectedCallbackArg } from '@components';

import type { DateRangeSelection } from '../types';

type DateRangeTuple = DateSelectedCallbackArg['value'];

export function toPickerValue(range?: Partial<DateRangeSelection> | null): DateRangeTuple | undefined {
    if (!range?.fromDate || !range.toDate) {
        return undefined;
    }

    return [new Date(range.fromDate), new Date(range.toDate)];
}

export function fromPickerValue({ value }: DateSelectedCallbackArg): DateRangeSelection | undefined {
    const [fromDate, toDate] = value || [];

    return fromDate && toDate ? { fromDate, toDate } : undefined;
}

export function normalizeDateRange(value: unknown): DateRangeSelection | undefined {
    const range = Array.isArray(value) ? { fromDate: value[0], toDate: value[1] } : (value as Partial<DateRangeSelection> | undefined);
    const { fromDate, toDate } = range || {};

    return fromDate && toDate ? { fromDate: new Date(fromDate), toDate: new Date(toDate) } : undefined;
}
