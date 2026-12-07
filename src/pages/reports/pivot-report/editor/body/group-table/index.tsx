import { useMemo } from 'react';

import { Column, ScrollableTable, TBody, THead, type TableColumnLayout } from '@components';

import { usePivotConfig, useReportData } from '../../../store/pivot-config';
import type { ReportCell } from '../../../types';

import { getHeaderColumnIds } from './header-column-ids';
import './GroupTable.css';

function saveColumnWidths({ widths }: TableColumnLayout) {
    usePivotConfig.setState({ columnWidths: widths });
}

export default function GroupTable() {
    const reportName = usePivotConfig(({ queryName }) => queryName);
    const columnWidths = usePivotConfig(({ columnWidths }) => columnWidths);
    const reportData = useReportData(({ reportData }) => reportData);

    const header = reportData?.header;
    const headerColumnIds = useMemo(() => (header ? getHeaderColumnIds(header) : undefined), [header]);
    const columnLayout = useMemo<TableColumnLayout>(() => ({ widths: columnWidths }), [columnWidths]);

    if (!reportData || !headerColumnIds) {
        return null;
    }

    return (
        <div className="h-full overflow-auto">
            <ScrollableTable
                className="pivot-group-table"
                exportSheetName={reportName}
                resizableColumns
                columnLayout={columnLayout}
                onColumnLayoutChange={saveColumnWidths}
            >
                <THead>
                    {reportData.header.map((cells, i) => (
                        <tr key={i}>
                            {cells.map((cell, ci) => (
                                <HeaderCell key={ci} cell={cell} columnId={headerColumnIds.get(cell)} />
                            ))}
                        </tr>
                    ))}
                </THead>
                <TBody>
                    {reportData.body.map((cells, i) => (
                        <tr key={i}>
                            {cells.map((cell, ci) => (
                                <BodyCell key={ci} cell={cell} />
                            ))}
                        </tr>
                    ))}
                </TBody>
            </ScrollableTable>
        </div>
    );
}

interface HeaderCellProps {
    cell: ReportCell;
    columnId?: string;
}

function HeaderCell({ cell, columnId }: HeaderCellProps) {
    const { value, headerText, tagProps, renderer } = cell;
    const { Component, props: cProps } = renderer || {};
    const { colSpan, rowSpan, className, style, title } = tagProps || {};

    return (
        <Column id={columnId} colSpan={colSpan} rowSpan={rowSpan} className={className} style={style} title={title}>
            {Component ? <Component {...cProps} value={value} tag={null} /> : headerText || ' '}
        </Column>
    );
}

function BodyCell({ cell }: { cell: ReportCell }) {
    const { value, tagProps, renderer } = cell;
    const { Component, props: cProps } = renderer || {};

    if (Component) {
        return <Component {...cProps} value={value} tag="td" tagProps={tagProps} />;
    }

    return <td {...tagProps}>{value || ' '}</td>;
}
