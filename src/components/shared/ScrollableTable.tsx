import {
    Children,
    createContext,
    CSSProperties,
    Fragment,
    isValidElement,
    ReactElement,
    ReactNode,
    useCallback,
    useContext,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';

import classNames from 'classnames';

import { ColumnResizer, useDrag, useDrop } from '@components';

import {
    applyBodyColumnWidths,
    applyColumnOrder,
    getHeaderColumnOrder,
    invalidateColumnGrid,
    sanitizeColumnLayout,
    type ColumnGridState,
} from './scrollable-table-widths';
import './ScrollableTable.css';

export interface TableColumnLayout {
    widths?: Record<string, number>;
    order?: string[];
}

export interface ColumnDragSource {
    type: string;
    containerId: string;
}

interface TableContextType {
    dataset: any[];
    sortBy: string | null;
    isDesc: boolean;
    onSort: (field: string) => void;
}

interface ColumnLayoutContextType {
    resizable: boolean;
    reorderable: boolean;
    widths: Record<string, number>;
    dragSource: ColumnDragSource;
    setWidth: (id: string, width: number | null, commit: boolean) => void;
    moveColumn: (sourceId: string, targetId: string, after: boolean) => void;
}

const TableContext = createContext<TableContextType | null>(null);
const ColumnLayoutContext = createContext<ColumnLayoutContextType | null>(null);
const ColumnOrderContext = createContext<string[] | undefined>(undefined);

const emptyLayout: TableColumnLayout = {};
const emptyDataset: any[] = [];
const emptyWidths: Record<string, number> = {};
const minColumnWidth = 40;
const columnDragType = 'scroll-table-column';

export interface ScrollableTableProps {
    dataset?: any[];
    sortBy?: string | null;
    isDesc?: boolean;
    onSort?: (sortBy: string, isDesc: boolean) => boolean;
    className?: string;
    style?: CSSProperties;
    containerStyle?: CSSProperties;
    height?: string;
    exportable?: boolean;
    exportSheetName?: string;
    resizableColumns?: boolean;
    reorderableColumns?: boolean;
    columnLayout?: TableColumnLayout;
    onColumnLayoutChange?: (layout: TableColumnLayout) => void;
    columnDragSource?: ColumnDragSource;
    children: ReactNode;
}

function withoutKey(values: Record<string, number> | undefined, key: string) {
    const result = { ...values };
    delete result[key];
    return result;
}

function moveId(order: string[], sourceId: string, targetId: string, after: boolean) {
    const result = order.filter((id) => id !== sourceId);
    const targetIndex = result.indexOf(targetId);
    if (targetIndex < 0) {
        return order;
    }
    result.splice(after ? targetIndex + 1 : targetIndex, 0, sourceId);
    return result;
}

export function ScrollableTable({
    dataset: initialDataset,
    sortBy: initialSortBy = null,
    isDesc: initialIsDesc = false,
    onSort,
    className,
    style,
    containerStyle,
    height,
    exportable = true,
    exportSheetName,
    resizableColumns = false,
    reorderableColumns = false,
    columnLayout,
    onColumnLayoutChange,
    columnDragSource,
    children,
}: ScrollableTableProps) {
    // Track user-initiated sort when handled internally (no parent override)
    const [internalSort, setInternalSort] = useState<{ sortBy: string | null; isDesc: boolean } | null>(null);
    // Sorted data when sorting is handled internally (not by parent via onSort)
    const [internalSorted, setInternalSorted] = useState<{ sourceRef: any[]; sorted: any[] } | null>(null);
    // Layout changed by the user, kept only while the layout passed by the parent is the one it was derived from
    const [localLayout, setLocalLayout] = useState<{ source: TableColumnLayout | undefined; layout: TableColumnLayout } | null>(null);

    const tableRef = useRef<HTMLTableElement>(null);
    const gridRef = useRef<ColumnGridState>({ grid: null, styledCells: new Map() });
    const tableId = useId();

    // Use internal sort state only when present, otherwise defer to parent-controlled props
    const sortBy = internalSort ? internalSort.sortBy : (initialSortBy ?? null);
    const isDesc = internalSort ? internalSort.isDesc : (initialIsDesc ?? false);

    // Use internal sorted data only while its source reference still matches the incoming dataset
    const dataset = useMemo(
        () => (internalSorted && internalSorted.sourceRef === initialDataset ? internalSorted.sorted : initialDataset) ?? emptyDataset,
        [internalSorted, initialDataset],
    );

    const sourceLayout = useMemo(() => (columnLayout ? sanitizeColumnLayout(columnLayout) : emptyLayout), [columnLayout]);
    const layout = localLayout && localLayout.source === columnLayout ? localLayout.layout : sourceLayout;
    const widths = (resizableColumns && layout.widths) || emptyWidths;
    const order = reorderableColumns ? layout.order : undefined;

    const handleSort = useCallback(
        (field: string) => {
            const newIsDesc = field === sortBy ? !isDesc : false;

            if (onSort?.(field, newIsDesc)) {
                // When sort is applied, parent controls sortBy/isDesc via props — no local state update needed
                return;
            }

            const src = initialDataset ?? [];
            const sorted = [...src].sort((a, b) => {
                const aVal = a[field];
                const bVal = b[field];

                if (aVal < bVal) return newIsDesc ? 1 : -1;
                if (aVal > bVal) return newIsDesc ? -1 : 1;
                return 0;
            });

            setInternalSorted({ sourceRef: src, sorted });
            setInternalSort({ sortBy: field, isDesc: newIsDesc });
        },
        [sortBy, isDesc, onSort, initialDataset],
    );

    const updateLayout = useCallback(
        (newLayout: TableColumnLayout, commit: boolean) => {
            setLocalLayout({ source: columnLayout, layout: newLayout });
            if (commit) {
                onColumnLayoutChange?.(newLayout);
            }
        },
        [columnLayout, onColumnLayoutChange],
    );

    const setWidth = useCallback(
        (id: string, width: number | null, commit: boolean) => {
            const newWidths = width === null ? withoutKey(layout.widths, id) : { ...layout.widths, [id]: width };
            updateLayout({ ...layout, widths: newWidths }, commit);
        },
        [layout, updateLayout],
    );

    const moveColumn = useCallback(
        (sourceId: string, targetId: string, after: boolean) => {
            const thead = tableRef.current?.tHead;
            if (!thead || sourceId === targetId) {
                return;
            }
            const currentOrder = getHeaderColumnOrder(thead);
            if (!currentOrder.includes(sourceId)) {
                return;
            }
            const newOrder = moveId(currentOrder, sourceId, targetId, after);
            if (newOrder.join() !== currentOrder.join()) {
                updateLayout({ ...layout, order: newOrder }, true);
            }
        },
        [layout, updateLayout],
    );

    const dragSource = useMemo(() => columnDragSource ?? { type: columnDragType, containerId: tableId }, [columnDragSource, tableId]);

    const tableContext = useMemo(() => ({ dataset, sortBy, isDesc, onSort: handleSort }), [dataset, sortBy, isDesc, handleSort]);

    const layoutContext = useMemo(
        () => ({
            resizable: resizableColumns,
            reorderable: reorderableColumns,
            widths,
            dragSource,
            setWidth,
            moveColumn,
        }),
        [resizableColumns, reorderableColumns, widths, dragSource, setWidth, moveColumn],
    );

    useLayoutEffect(() => {
        if (tableRef.current) {
            applyBodyColumnWidths(tableRef.current, widths, gridRef.current);
        }
    }, [widths]);

    const hasWidths = widths !== emptyWidths && Object.keys(widths).length > 0;
    const widthsRef = useRef(widths);

    useEffect(() => {
        widthsRef.current = widths;
    }, [widths]);

    useEffect(() => {
        const table = tableRef.current;
        if (!table || !hasWidths) {
            return;
        }

        const state = gridRef.current;
        const observer = new MutationObserver(() => {
            invalidateColumnGrid(state);
            applyBodyColumnWidths(table, widthsRef.current, state);
        });
        observer.observe(table, { childList: true, subtree: true });
        return () => observer.disconnect();
    }, [hasWidths]);

    return (
        <div className="scroll-table-container" style={containerStyle || (height ? { height } : undefined)}>
            <TableContext.Provider value={tableContext}>
                <ColumnLayoutContext.Provider value={layoutContext}>
                    <ColumnOrderContext.Provider value={order}>
                        <table
                            ref={tableRef}
                            className={classNames('border-collapse', className, exportable && 'exportable')}
                            style={style}
                            data-export-sheet-name={exportSheetName}
                        >
                            {children}
                        </table>
                    </ColumnOrderContext.Provider>
                </ColumnLayoutContext.Provider>
            </TableContext.Provider>
        </div>
    );
}

interface THeadProps {
    className?: string;
    style?: CSSProperties;
    exportIgnore?: boolean;
    children: ReactNode;
}

export function THead({ className, style, exportIgnore, children }: THeadProps) {
    const ref = useRef<HTMLTableSectionElement>(null);

    useEffect(() => {
        const thead = ref.current;
        if (!thead) return;

        const updateOffsets = () => {
            const rows = thead.querySelectorAll<HTMLTableRowElement>(':scope > tr');
            let offset = 0;
            rows.forEach((row) => {
                row.querySelectorAll<HTMLTableCellElement>('th, td').forEach((cell) => {
                    cell.style.top = `${offset}px`;
                });
                offset += row.offsetHeight;
            });
        };

        updateOffsets();

        const observer = new ResizeObserver(updateOffsets);
        observer.observe(thead);
        return () => observer.disconnect();
    }, []);

    return (
        <thead ref={ref} className={className} style={style} {...(exportIgnore ? { 'data-export-ignore': 'true' } : {})}>
            {children}
        </thead>
    );
}

interface TBodyProps {
    className?: string;
    style?: CSSProperties;
    children: ReactNode | ((data: any, index: number) => ReactNode);
}

export function TBody({ className, style, children }: TBodyProps) {
    const context = useContext(TableContext);

    if (!context) {
        return null;
    }

    const { dataset } = context;

    if (typeof children === 'function') {
        if (!dataset || dataset.length === 0) {
            return null;
        }
        return (
            <tbody className={className} style={style}>
                {dataset.map((data, index) => (children as (data: any, index: number) => ReactNode)(data, index))}
            </tbody>
        );
    }

    return (
        <tbody className={className} style={style}>
            {children}
        </tbody>
    );
}

interface NoDataRowProps {
    span: number;
    children: ReactNode;
}

export function NoDataRow({ span, children }: NoDataRowProps) {
    const context = useContext(TableContext);

    if (!context) {
        return null;
    }

    const { dataset } = context;

    if (dataset && dataset.length > 0) {
        return null;
    }

    return (
        <tbody>
            <tr>
                <td colSpan={span} className="text-center py-8 text-(--text-secondary)">
                    {children}
                </td>
            </tr>
        </tbody>
    );
}

function getCellColumnId(cell: ReactElement): string | null {
    if (cell.type === Column) {
        return (cell.props as ColumnProps).id ?? null;
    }
    return cell.key;
}

const getNodeColumnId = (cell: ReactNode) => (isValidElement(cell) ? getCellColumnId(cell) : null);

/**
 * Cells are identified by the id of the Column in header rows and by the key of the cell in body rows.
 */
function orderCells(children: ReactNode, order: string[]): ReactNode {
    const cells: ReactNode[] = [];
    Children.forEach(children, (cell) => cells.push(cell));

    const ordered = applyColumnOrder(cells, order, getNodeColumnId);
    if (ordered === cells) {
        return children;
    }

    return ordered.map((cell, index) => {
        const id = getNodeColumnId(cell);
        return <Fragment key={id === null ? `i:${index}` : `c:${id}`}>{cell}</Fragment>;
    });
}

interface TRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
    children: ReactNode;
}

export function TRow({ children, ...props }: TRowProps) {
    const order = useContext(ColumnOrderContext);
    return <tr {...props}>{order?.length ? orderCells(children, order) : children}</tr>;
}

interface ColumnProps {
    id?: string;
    sortBy?: string;
    className?: string;
    style?: CSSProperties;
    title?: string;
    noExport?: boolean;
    rowSpan?: number;
    colSpan?: number;
    resizable?: boolean;
    reorderable?: boolean;
    dragRef?: ((el: HTMLTableCellElement | null) => void) | null;
    children: ReactNode;
}

function getWidthStyle(width: number | undefined): CSSProperties | undefined {
    return width ? { width, minWidth: width, maxWidth: width, boxSizing: 'border-box' } : undefined;
}

export function Column(props: ColumnProps) {
    const table = useContext(TableContext);
    const layout = useContext(ColumnLayoutContext);

    if (!table || !layout) {
        return null;
    }

    if (props.id && layout.reorderable && props.reorderable !== false) {
        return <ReorderableColumn {...props} id={props.id} table={table} layout={layout} />;
    }

    return <ColumnHeader {...props} table={table} layout={layout} />;
}

interface ColumnHeaderProps extends ColumnProps {
    table: TableContextType;
    layout: ColumnLayoutContextType;
    cellRef?: (el: HTMLTableCellElement | null) => void;
    reorderId?: string;
    isDragging?: boolean;
    dropPosition?: 'before' | 'after';
}

function ColumnHeader({
    id,
    sortBy: sortField,
    className,
    style,
    title,
    noExport,
    rowSpan,
    colSpan,
    resizable,
    dragRef,
    children,
    table,
    layout,
    cellRef,
    reorderId,
    isDragging,
    dropPosition,
}: ColumnHeaderProps) {
    const { sortBy, isDesc, onSort } = table;
    const { setWidth } = layout;
    const canResize = !!id && layout.resizable && resizable !== false && (colSpan ?? 1) === 1;
    const width = id ? layout.widths[id] : undefined;
    const isDraggable = dragRef != null || !!reorderId;

    const handleClick = () => {
        if (sortField) {
            onSort(sortField);
        }
    };

    const handleResize = useCallback((value: number) => id && setWidth(id, value, false), [id, setWidth]);
    const handleResizeEnd = useCallback((value: number) => id && setWidth(id, value, true), [id, setWidth]);
    const handleReset = useCallback(() => id && setWidth(id, null, true), [id, setWidth]);

    return (
        <th
            ref={cellRef ?? dragRef}
            className={classNames(
                sortField ? 'cursor-pointer select-none' : isDraggable && 'cursor-move',
                isDragging && 'col-dragging',
                dropPosition && `col-drop-${dropPosition}`,
                className,
            )}
            style={canResize && width ? { ...style, ...getWidthStyle(width) } : style}
            title={title}
            onClick={handleClick}
            {...(noExport ? { 'data-no-export': 'true' } : {})}
            data-col-id={id}
            data-col-reorder={reorderId}
            rowSpan={rowSpan}
            colSpan={colSpan}
        >
            <div className="flex items-center gap-2">
                {children}
                {sortField && (
                    <span
                        className={classNames('fa', {
                            'fa-sort': sortBy !== sortField,
                            'fa-sort-asc': sortBy === sortField && !isDesc,
                            'fa-sort-desc': sortBy === sortField && isDesc,
                        })}
                    />
                )}
            </div>
            {canResize && (
                <ColumnResizer
                    label={`Resize ${typeof children === 'string' ? children : id} column`}
                    minWidth={minColumnWidth}
                    onResize={handleResize}
                    onResizeEnd={handleResizeEnd}
                    onReset={handleReset}
                />
            )}
        </th>
    );
}

interface ReorderableColumnProps extends ColumnProps {
    id: string;
    table: TableContextType;
    layout: ColumnLayoutContextType;
}

function ReorderableColumn({ dragRef: externalDragRef, ...props }: ReorderableColumnProps) {
    const { id, layout } = props;
    const { dragSource, moveColumn } = layout;

    const { dragRef: ownDragRef, isDragging } = useDrag({
        containerId: dragSource.containerId,
        index: 0,
        id,
        item: id,
        itemType: columnDragType,
        canDrag: !externalDragRef,
        delay: 0,
        axis: 'x',
        disableNativeDrag: false,
        dragPreview: 'default',
    });

    const { dropRef, position, isOverCurrent, canDrop } = useDrop({
        containerId: dragSource.containerId,
        index: 0,
        id,
        accept: dragSource.type === columnDragType ? columnDragType : [dragSource.type, columnDragType],
        orientation: 'horizontal',
        dropPosition: 'auto',
        canDrop: (item) => item.containerId === dragSource.containerId && item.id !== id,
        onDrop: (item, result) => moveColumn(String(item.id), id, result.position === 'after'),
    });

    const sourceRef = externalDragRef ?? ownDragRef;
    const cellRef = useCallback(
        (el: HTMLTableCellElement | null) => {
            sourceRef?.(el);
            dropRef(el);
        },
        [sourceRef, dropRef],
    );

    return (
        <ColumnHeader
            {...props}
            cellRef={cellRef}
            reorderId={id}
            isDragging={isDragging}
            dropPosition={isOverCurrent && canDrop && (position === 'before' || position === 'after') ? position : undefined}
        />
    );
}
