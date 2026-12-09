import { useEffect, useState } from 'react';

import classNames from 'classnames';

import { inject } from '@services';

import { BlockLoading, Button } from '@components';

import { gadgetList, type GadgetInfo } from '../../../gadgets/gadget-list';
import { builderReportType } from '../../reports/report-builder/report-store';
import { getGadgetIdentity } from '../gadget-registry';

interface AddGadgetProps {
    show: boolean;
    onHide: () => void;
    addedGadgets: Array<{ name: string; settings?: any }>;
    addGadget: (gadgetId: string, settings?: any) => void;
    removeGadget: (gadgetId: string) => void;
}

interface SavedReportListItem {
    id: number;
    queryName: string;
    reportType: string;
    advanced?: boolean;
    isNew?: boolean;
    outputCount?: number | null;
}

function toReportGadget(r: SavedReportListItem): GadgetInfo {
    if (r.reportType === 'pivot') {
        return {
            id: `PR:${r.id}:${r.queryName}`,
            icon: 'fa-table-cells',
            name: r.queryName,
            isOld: false,
            details: 'Pivot report built by you. Its parameters can be changed from the gadget.',
        };
    }

    if (r.reportType === builderReportType) {
        return {
            id: `RB:${r.id}:${r.queryName}`,
            icon: 'fa-chart-line',
            name: r.queryName,
            isOld: false,
            details: 'Report built with the Report Builder. Its parameters can be changed from the gadget.',
        };
    }

    return {
        id: `${r.advanced ? 'AR' : r.isNew ? 'CR' : 'SQ'}:${r.id}:${r.queryName}`,
        icon: 'fa-filter',
        name: r.queryName,
        isOld: !(r.isNew || r.advanced),
        details: !r.advanced
            ? `${r.outputCount} columns displayed in table format${
                  r.isNew ? ' with interactive option to sort and group based on columns.' : ' (deprecated, not allowed to add to dashboard)'
              }`
            : '<no details available>',
    };
}

async function loadGadgetList(): Promise<GadgetInfo[]> {
    const { $report } = inject('ReportService');

    try {
        const reports = (await $report.getReportsList()) as SavedReportListItem[];
        return [...gadgetList, ...reports.map(toReportGadget)];
    } catch {
        return gadgetList;
    }
}

export function AddGadget({ show, onHide, addedGadgets, addGadget, removeGadget }: AddGadgetProps) {
    const [gadgets, setGadgets] = useState<GadgetInfo[] | null>(null);

    useEffect(() => {
        if (show && !gadgets) {
            loadGadgetList().then(setGadgets);
        }
    }, [show, gadgets]);

    const containerClassName = classNames(
        'fixed top-12 right-0 h-[calc(100vh-3rem)] border-l border-(--border-primary) overflow-hidden bg-(--bg-primary) transition-all duration-300 z-40 shadow-(--shadow-lg)',
        {
            'w-[350px]': show,
            'w-0': !show,
        },
    );

    return (
        <div className={containerClassName}>
            <div className="h-full w-[350px] overflow-y-auto">
                <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-2.5 bg-(--bg-tertiary) border-b border-(--border-primary)">
                    <h2 className="font-semibold text-sm text-primary">Add a Gadget</h2>
                    <Button layout="plain" leftIcon={<i className="fa fa-times" />} onClick={onHide} title="Close" />
                </div>
                <div className="px-4 pb-4">
                    {!gadgets && <BlockLoading />}
                    {gadgets?.map((gadget) => (
                        <GadgetItem
                            key={gadget.id}
                            gadget={gadget}
                            addedGadgets={addedGadgets}
                            addGadget={addGadget}
                            removeGadget={removeGadget}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}

interface GadgetItemProps {
    gadget: GadgetInfo;
    addedGadgets: Array<{ name: string; settings?: any }>;
    addGadget: (gadgetId: string, settings?: any) => void;
    removeGadget: (gadgetId: string) => void;
}

function GadgetItem({ gadget, addedGadgets, addGadget, removeGadget }: GadgetItemProps) {
    const identity = getGadgetIdentity(gadget.id);
    const added = addedGadgets.some((w: any) => getGadgetIdentity(w.name) === identity);

    const handleAdd = () => addGadget(gadget.id);
    const handleRemove = () => removeGadget(gadget.id);

    return (
        <div className="w-full py-3 border-b border-(--border-primary)">
            <div className="mb-2">
                <span className="block font-semibold leading-tight text-primary">{gadget.name}</span>
                <span className="block pt-2 text-sm text-secondary">{gadget.details}</span>
            </div>
            <div className="mt-2">
                {!added && (
                    <Button
                        variant="default"
                        leftIcon={<i className="fa fa-plus" />}
                        label="Add"
                        disabled={gadget.isOld}
                        onClick={handleAdd}
                        size="sm"
                    />
                )}
                {added && (
                    <Button variant="default" leftIcon={<i className="fa fa-times" />} onClick={handleRemove} size="sm">
                        Remove
                    </Button>
                )}
            </div>
        </div>
    );
}
