interface ColumnGrid {
    columnIndexById: Map<string, number>;
    columnCount: number;
    cellsByColumn: HTMLTableCellElement[][];
}

interface OriginalCellStyle {
    width: string;
    maxWidth: string;
    boxSizing: string;
}

export interface ColumnGridState {
    grid: ColumnGrid | null;
    styledCells: Map<HTMLTableCellElement, OriginalCellStyle>;
    tableMinWidth?: string;
}

function walkRows(rows: HTMLCollectionOf<HTMLTableRowElement>, visit: (cell: HTMLTableCellElement, column: number) => void): number {
    const remainingRowSpans: number[] = [];
    let columnCount = 0;

    for (const row of Array.from(rows)) {
        let column = 0;
        for (const cell of Array.from(row.cells)) {
            while (remainingRowSpans[column] > 0) {
                column++;
            }
            visit(cell, column);

            const colSpan = Math.max(1, cell.colSpan);
            const rowSpan = cell.rowSpan === 0 ? rows.length : cell.rowSpan;
            if (rowSpan > 1) {
                for (let i = 0; i < colSpan; i++) {
                    remainingRowSpans[column + i] = rowSpan;
                }
            }
            column += colSpan;
        }

        columnCount = Math.max(columnCount, column);
        for (let i = 0; i < remainingRowSpans.length; i++) {
            if (remainingRowSpans[i] > 0) {
                remainingRowSpans[i]--;
            }
        }
    }

    return columnCount;
}

function buildColumnGrid(table: HTMLTableElement): ColumnGrid {
    const columnIndexById = new Map<string, number>();
    const cellsByColumn: HTMLTableCellElement[][] = [];

    const columnCount = table.tHead
        ? walkRows(table.tHead.rows, (cell, column) => {
              const id = cell.dataset.colId;
              if (id && cell.colSpan === 1) {
                  columnIndexById.set(id, column);
              }
          })
        : 0;

    const sections = [...Array.from(table.tBodies), ...(table.tFoot ? [table.tFoot] : [])];
    sections.forEach((section) =>
        walkRows(section.rows, (cell, column) => {
            if (cell.colSpan === 1) {
                (cellsByColumn[column] ??= []).push(cell);
            }
        }),
    );

    return { columnIndexById, columnCount, cellsByColumn };
}

export function invalidateColumnGrid(state: ColumnGridState) {
    state.grid = null;
}

/**
 * Browsers ignore the max-width of a header cell when sizing a column, but not the max-width of the body cells.
 * Hence the width chosen by the user is applied to every body cell of the column as well.
 */
export function applyBodyColumnWidths(table: HTMLTableElement, widths: Record<string, number>, state: ColumnGridState) {
    const grid = (state.grid ??= buildColumnGrid(table));
    const cellWidths = new Map<HTMLTableCellElement, number>();
    let sizedColumns = 0;

    grid.columnIndexById.forEach((column, id) => {
        const width = widths[id];
        if (!width) {
            return;
        }
        sizedColumns++;
        grid.cellsByColumn[column]?.forEach((cell) => cellWidths.set(cell, width));
    });

    state.styledCells.forEach((original, cell) => {
        if (!cellWidths.has(cell)) {
            cell.style.width = original.width;
            cell.style.maxWidth = original.maxWidth;
            cell.style.boxSizing = original.boxSizing;
            delete cell.dataset.colSized;
            state.styledCells.delete(cell);
        }
    });

    cellWidths.forEach((width, cell) => {
        if (!state.styledCells.has(cell)) {
            state.styledCells.set(cell, { width: cell.style.width, maxWidth: cell.style.maxWidth, boxSizing: cell.style.boxSizing });
        }
        const value = `${width}px`;
        cell.style.width = value;
        cell.style.maxWidth = value;
        cell.style.boxSizing = 'border-box';
        cell.dataset.colSized = '';
    });

    // When every column has a width, the table must not be stretched to the container as that would widen the columns again
    const allColumnsSized = sizedColumns > 0 && sizedColumns >= grid.columnCount;
    if (allColumnsSized && state.tableMinWidth === undefined) {
        state.tableMinWidth = table.style.minWidth;
        table.style.minWidth = 'auto';
    } else if (!allColumnsSized && state.tableMinWidth !== undefined) {
        table.style.minWidth = state.tableMinWidth;
        state.tableMinWidth = undefined;
    }
}

export function sanitizeColumnLayout(value: unknown): { widths?: Record<string, number>; order?: string[] } {
    if (!value || typeof value !== 'object') {
        return {};
    }
    const { widths, order } = value as { widths?: unknown; order?: unknown };
    const validWidths =
        widths && typeof widths === 'object'
            ? Object.fromEntries(Object.entries(widths).filter(([, width]) => typeof width === 'number' && Number.isFinite(width) && width > 0))
            : undefined;
    const validOrder = Array.isArray(order) ? order.filter((id): id is string => typeof id === 'string') : undefined;
    return { ...(validWidths && { widths: validWidths }), ...(validOrder && { order: validOrder }) };
}

/**
 * Only the items whose id is part of the order exchange their places, all other items stay where they are.
 */
export function applyColumnOrder<T>(items: T[], order: string[], getId: (item: T) => string | null | undefined): T[] {
    const rankById = new Map(order.map((id, index) => [id, index]));
    const slots: number[] = [];
    const movable: { item: T; rank: number }[] = [];

    items.forEach((item, index) => {
        const id = getId(item);
        const rank = id == null ? undefined : rankById.get(id);
        if (rank !== undefined) {
            slots.push(index);
            movable.push({ item, rank });
        }
    });

    if (movable.length < 2) {
        return items;
    }

    movable.sort((a, b) => a.rank - b.rank);
    const ordered = [...items];
    slots.forEach((slot, index) => {
        ordered[slot] = movable[index].item;
    });
    return ordered;
}

export function getHeaderColumnOrder(thead: HTMLTableSectionElement): string[] {
    return Array.from(thead.querySelectorAll<HTMLTableCellElement>('th[data-col-reorder]')).map((th) => th.dataset.colReorder ?? '');
}
