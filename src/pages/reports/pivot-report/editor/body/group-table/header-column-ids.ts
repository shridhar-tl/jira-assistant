import type { ReportCell } from '../../../types';

function getValueText(value: unknown): string {
    if (value === null || value === undefined) {
        return '';
    }
    if (typeof value !== 'object') {
        return String(value);
    }
    const { key, id, name, displayName, value: innerValue } = value as Record<string, unknown>;
    const text = key ?? id ?? name ?? displayName ?? innerValue;
    return text === undefined || text === null ? '' : String(text);
}

function getCellLabel(cell: ReportCell): string {
    return `${cell.key ?? ''}=${cell.headerText ?? getValueText(cell.value)}`;
}

/**
 * Columns are identified by the labels of all the header cells above them, so that the width chosen for a column
 * stays with it even when the report is regenerated with different data.
 */
export function getHeaderColumnIds(header: ReportCell[][]): Map<ReportCell, string> {
    const labelsByRow: string[][] = header.map(() => []);
    const placements: { cell: ReportCell; row: number; column: number }[] = [];
    const remainingRowSpans: number[] = [];

    header.forEach((cells, row) => {
        let column = 0;
        cells.forEach((cell) => {
            while (remainingRowSpans[column] > 0) {
                column++;
            }
            const colSpan = Math.max(1, Number(cell.tagProps?.colSpan) || 1);
            const rowSpan = Math.max(1, Number(cell.tagProps?.rowSpan) || 1);
            const label = getCellLabel(cell);

            for (let r = row; r < Math.min(header.length, row + rowSpan); r++) {
                for (let c = column; c < column + colSpan; c++) {
                    labelsByRow[r][c] = label;
                }
            }
            for (let c = column; c < column + colSpan; c++) {
                remainingRowSpans[c] = rowSpan;
            }
            if (colSpan === 1) {
                placements.push({ cell, row, column });
            }
            column += colSpan;
        });

        for (let c = 0; c < remainingRowSpans.length; c++) {
            if (remainingRowSpans[c] > 0) {
                remainingRowSpans[c]--;
            }
        }
    });

    const ids = new Map<ReportCell, string>();
    const usedIds = new Map<string, number>();
    placements.forEach(({ cell, row, column }) => {
        const path = labelsByRow
            .slice(0, row + 1)
            .map((labels) => labels[column] ?? '')
            .filter((label, index, all) => index === 0 || label !== all[index - 1])
            .join('/');
        const count = usedIds.get(path) ?? 0;
        usedIds.set(path, count + 1);
        ids.set(cell, count ? `${path}#${count}` : path);
    });

    return ids;
}
