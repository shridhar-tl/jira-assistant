import { useCallback } from 'react';

import { useNavigate } from 'react-router';

import { Button } from '@components';

import { getDefinition, openSaveDialog, usePivotStoreApi } from '../../store/pivot-store';
import { deleteReport, getReportsHomePath, saveReport } from '../../utils/common';
import { generateReport } from '../../viewer/generator';

interface ControlButtonsProps {
    reportId?: string;
}

export default function ControlButtons({ reportId }: ControlButtonsProps) {
    const navigate = useNavigate();
    const store = usePivotStoreApi();
    const generate = useCallback(() => generateReport(store), [store]);
    const showSaveDialog = useCallback(() => openSaveDialog(store), [store]);

    const saveReportHandler = useCallback(async () => {
        if (reportId) {
            await saveReport(store);
        } else {
            openSaveDialog(store);
        }
    }, [store, reportId]);

    const deleteCurrentReport = useCallback(async () => {
        const { id, queryName, createdBy } = getDefinition(store);

        if (id && (await deleteReport(id, queryName)) && createdBy) {
            navigate(getReportsHomePath(createdBy));
        }
    }, [store, navigate]);

    return (
        <div className="flex items-center gap-1">
            <Button layout="plain" leftIcon={<span className="fa fa-play" />} onClick={generate} title="Generate the report" />
            {!!reportId && (
                <Button
                    layout="plain"
                    leftIcon={<span className="fa fa-trash" />}
                    onClick={deleteCurrentReport}
                    title="Delete this report"
                    className="text-red-600"
                />
            )}
            <Button layout="plain" leftIcon={<span className="fa fa-save" />} onClick={saveReportHandler} title="Save this report" />
            {!!reportId && (
                <Button layout="plain" leftIcon={<span className="fa fa-copy" />} onClick={showSaveDialog} title="Rename report or save as new report" />
            )}
        </div>
    );
}
