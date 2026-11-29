export const ExportFormat = {
    XLSX: 'XLSX',
    CSV: 'CSV',
    PDF: 'PDF',
};

export function getCellExportData(cell: HTMLTableCellElement): string | null {
    const child = cell.querySelector<HTMLElement>('[data-export-data]');
    return cell.getAttribute('data-export-data') || child?.getAttribute('data-export-data') || null;
}
