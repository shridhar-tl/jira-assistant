import type { FlowComposer } from 'fluxo-ui/pdf';

import { inject } from '@services';

import { exportCsv } from '../utils/helpers';

import { ExportFormat, getCellExportData } from './export-format';

function isVisible(el: Element): boolean {
    return (el as HTMLElement).offsetParent !== null;
}

interface ChartCanvasInfo {
    canvas: HTMLCanvasElement;
    width: number;
    height: number;
    title: string;
}

function getExportableCharts(root: Element): ChartCanvasInfo[] {
    const wrappers = Array.from(
        root.querySelectorAll<HTMLElement>('.exportable-image:not([data-no-export-image])'),
    );
    const result: ChartCanvasInfo[] = [];
    for (const wrapper of wrappers) {
        const canvas = wrapper.querySelector<HTMLCanvasElement>('canvas');
        if (!canvas) continue;
        const width = wrapper.offsetWidth || canvas.offsetWidth || canvas.width;
        const height = wrapper.offsetHeight || canvas.offsetHeight || canvas.height;
        const titleEl = wrapper.closest('[data-chart-title]');
        const title = titleEl?.getAttribute('data-chart-title') || '';
        result.push({ canvas, width, height, title });
    }
    return result;
}

function canvasToDataUrlWithBackground(canvas: HTMLCanvasElement, backgroundColor: string): string {
    const offscreen = document.createElement('canvas');
    offscreen.width = canvas.width;
    offscreen.height = canvas.height;
    const ctx = offscreen.getContext('2d')!;
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, offscreen.width, offscreen.height);
    ctx.drawImage(canvas, 0, 0);
    return offscreen.toDataURL('image/png');
}

const noTableToExportMessage = 'The current view has no table to export as CSV. Switch to a view showing a table and export again.';

const pdfMargin = 40;
const pdfChartGap = 16;
const pdfStripeColor = '#f1f5f9';

function readExportText(text: string, cell: HTMLTableCellElement): string {
    return getCellExportData(cell) || text;
}

function isRowExportable(row: HTMLTableRowElement): boolean {
    return row.getAttribute('data-export-ignore') !== 'true' && row.parentElement?.getAttribute('data-export-ignore') !== 'true';
}

export class ExportHelper {
    element?: string | HTMLElement | Element;
    fileName?: string;
    format?: string;

    async export(): Promise<void> {
        if (this.format && this.format.toUpperCase() === 'XLSX') {
            await this.exportToXlsx();
        } else if (this.format && this.format === ExportFormat.PDF) {
            await this.exportToPDF();
        } else {
            this.exportToCsv();
        }
    }

    private getElement(): Element | null {
        if (!this.element) return null;
        if (typeof this.element === 'string') {
            return document.querySelector(this.element);
        }
        return this.element;
    }

    private getPrimaryTable(root: Element): HTMLTableElement | null {
        if (root instanceof HTMLTableElement && root.classList.contains('exportable')) {
            return root;
        }
        const tables = Array.from(root.querySelectorAll<HTMLTableElement>('table.exportable'));
        return tables.find(isVisible) || tables[0] || null;
    }

    async exportToXlsx(): Promise<void> {
        const root = this.getElement();
        if (!root) return;

        const tables = Array.from(root.querySelectorAll<HTMLTableElement>('table.exportable'));
        if (tables.length === 0) return;

        const { default: Exporter } = await import('./Exporter');
        const exporter = new Exporter();
        tables.forEach((tbl) => exporter.addTable(tbl));

        const charts = getExportableCharts(root);
        if (charts.length > 0) {
            exporter.addChartImages(charts.map((c) => ({ dataUrl: canvasToDataUrlWithBackground(c.canvas, '#ffffff'), width: c.width, height: c.height, title: c.title })));
        }

        exporter.export(this.fileName || 'download');
    }

    exportToCsv(): void {
        const root = this.getElement();
        if (!root) return;

        const table = this.getPrimaryTable(root);
        if (!table || !isVisible(table)) {
            const { $message } = inject('MessageService');
            $message.warning(noTableToExportMessage, 'Nothing to export');
            return;
        }

        const sheetName = table.getAttribute('data-export-sheet-name') || this.fileName || 'download';
        this.exportTable(table, sheetName);
    }

    async exportToPDF(): Promise<void> {
        const root = this.getElement();
        if (!root) return;

        const table = this.getPrimaryTable(root);
        if (!table) return;

        const [{ createFlow, savePdf }, { buildPdfFromTable }] = await Promise.all([import('fluxo-ui/pdf'), import('fluxo-ui/pdf/html')]);

        const fileName = table.getAttribute('data-export-sheet-name') || this.fileName || 'download';
        const { doc } = buildPdfFromTable(table, {
            document: {
                orientation: 'landscape',
                unit: 'px',
                format: 'a3',
                margin: pdfMargin,
                metadata: { title: fileName },
            },
            extract: { includeRow: isRowExportable, transformText: readExportText },
            grid: { preset: 'lined', palette: { stripeBackground: pdfStripeColor }, overflowColumns: 'shrink' },
        });

        const charts = getExportableCharts(root);
        if (charts.length > 0) {
            this.addChartsToPdf(createFlow(doc, { gap: pdfChartGap }), charts);
        }

        savePdf(doc.build(), `${fileName}.pdf`);
    }

    private addChartsToPdf(flow: FlowComposer, charts: ChartCanvasInfo[]): void {
        flow.breakPage();

        for (const { canvas, width, height } of charts) {
            const dataUrl = canvasToDataUrlWithBackground(canvas, '#ffffff');
            const ratio = Math.min(flow.width / width, 1);
            const imgWidth = width * ratio;
            const imgHeight = height * ratio;

            flow.ensureSpace(imgHeight).custom((doc, y, contentWidth) => {
                doc.drawImage(dataUrl, { x: doc.margin.left + (contentWidth - imgWidth) / 2, y, width: imgWidth, height: imgHeight });
                return imgHeight;
            });
        }
    }

    exportTable(table: HTMLTableElement, fileName: string): void {
        const colInfo: Array<{ noExport?: boolean }> = [];

        const visibleTheadRows = Array.from(
            table.querySelectorAll<HTMLTableRowElement>('thead:not([data-export-ignore="true"]) tr:not([data-export-ignore="true"])'),
        ).filter((r) => isVisible(r));

        const visibleTbodyRows = Array.from(
            table.querySelectorAll<HTMLTableRowElement>('tbody tr:not([data-export-ignore="true"])'),
        ).filter((r) => isVisible(r));

        const visibleTfootRows = Array.from(
            table.querySelectorAll<HTMLTableRowElement>('tfoot:not([data-export-ignore="true"]) tr:not([data-export-ignore="true"])'),
        ).filter((r) => isVisible(r));

        const content =
            genData(visibleTheadRows, colInfo, false) +
            genData(visibleTbodyRows, colInfo, true) +
            genData(visibleTfootRows, colInfo, false);

        exportCsv(content, fileName);

        function getVal(td: HTMLTableCellElement): string {
            const defaultOpts = { encode: true, trim: true };
            let opts = { ...defaultOpts };
            const optsAttr = td.getAttribute('data-export-option');
            if (optsAttr && optsAttr.length > 10) {
                try {
                    opts = { ...defaultOpts, ...JSON.parse(optsAttr) };
                } catch {
                    opts = defaultOpts;
                }
            }

            const child = td.querySelector<HTMLElement>('[data-export-data]');
            let val = String(
                getCellExportData(td) ||
                (child && child.innerText) ||
                td.innerText ||
                '',
            ).replace(/\r?\n|\r/g, ' ');

            if (opts.trim) {
                val = val.trim();
            }

            if (val.indexOf('"') >= 0) {
                val = val.replace(/"/g, '""');
            }

            if (opts.encode && (val.indexOf(',') >= 0 || val.indexOf('"') >= 0)) {
                val = `"${val}"`;
            }

            return val;
        }

        function genData(rows: HTMLTableRowElement[], colInfoArr: Array<{ noExport?: boolean }>, repeatSpannedRows: boolean): string {
            const header: string[][] = [];

            const getExportedColumn = (start: number, span: number) => {
                for (let col = start; col < start + span; col++) {
                    if (!colInfoArr[col]?.noExport) {
                        return col;
                    }
                }
                return start;
            };
            rows.forEach((r, i) => {
                const cells = Array.from(r.querySelectorAll<HTMLTableCellElement>(':scope > th, :scope > td'));
                cells.forEach((c, _origJ) => {
                    let j: number;
                    // Find next available slot in this row (accounting for already-filled cells from colspan/rowspan)
                    if (!header[i]) {
                        header[i] = [];
                    }
                    j = _origJ;
                    // Skip already-filled slots (from previous rowspan)
                    while (header[i][j] !== null && header[i][j] !== undefined) {
                        j++;
                    }

                    const cellIsHidden = !isVisible(c);
                    if (!colInfoArr[j] || !colInfoArr[j].noExport) {
                        colInfoArr[j] = {
                            noExport: c.hasAttribute('data-no-export') || (cellIsHidden && !c.hasAttribute('data-force-export')),
                        };
                    }
                    const value = getVal(c);
                    const colspan = Math.max(parseInt(c.getAttribute('colspan') || '1', 10), 1);
                    const rowspan = Math.max(parseInt(c.getAttribute('rowspan') || '1', 10), 1);
                    const valueColumn = getExportedColumn(j, colspan);

                    for (let spanRow = 0; spanRow < rowspan; spanRow++) {
                        if (!header[i + spanRow]) {
                            header[i + spanRow] = [];
                        }
                        for (let spanCol = j; spanCol < j + colspan; spanCol++) {
                            const hasValue = spanCol === valueColumn && (!spanRow || repeatSpannedRows);
                            header[i + spanRow][spanCol] = hasValue ? value : '';
                        }
                    }
                });
            });

            let content = '';
            for (let r = 0; r < header.length; r++) {
                let rowC = '';
                const rowD = header[r];
                for (let c = 0; c < rowD.length; c++) {
                    if (colInfoArr[c]?.noExport) {
                        continue;
                    }
                    rowC += `,${rowD[c] || ''}`;
                }
                content += `${rowC.substring(1).replace(/\r?\n|\r/g, ' ')}\r\n`;
            }
            return content;
        }
    }
}
