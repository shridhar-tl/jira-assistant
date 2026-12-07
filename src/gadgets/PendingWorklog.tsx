import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useWorklogStore } from '@/stores/worklog-store';

import { inject } from '@services';

import { Button, ChangeTracker, Checkbox, ProjectColorDot, showContextMenu } from '@components';

import { getErrorMessage } from '@utils';

import { useWorklogMerge } from '@hooks';



import { GadgetActionType } from '@constants';


import { Column, NoDataRow, ScrollableTable, TBody, THead, TRow } from '../components/shared/ScrollableTable';
import Link from '../controls/Link';
import { Dialog } from '../dialogs/CommonDialog';
import { formatTs, getRowStatus } from '../services/utils-service';

import { GadgetContainer, dashboardEventEmitter, useBaseGadget, useGadgetColumnLayout, type BaseGadgetProps } from './BaseGadget';
import { GadgetTitle } from './constants';
import { GadgetAlert } from './shared';

interface PendingWorklogItem {
    id: number;
    ticketNo: string;
    ticketUrl: string;
    summary: string;
    assignee: string;
    dateStarted: string;
    displayDate: string;
    timeSpent: string;
    description: string;
    overrideTimeSpent?: string;
    selected: boolean;
    rowClass: string;
    copy?: boolean;
}

interface PendingWorklogEntry extends Omit<PendingWorklogItem, 'ticketUrl' | 'displayDate' | 'selected' | 'rowClass'> {
    status?: string;
}

const loadErrorMessage = 'Unable to fetch the worklogs pending to be uploaded.';
const uploadErrorMessage = 'Unable to upload the selected worklogs.';
const deleteErrorMessage = 'Unable to delete the selected worklogs.';

export default function PendingWorklog(props: BaseGadgetProps) {
    const [worklogs, setWorklogs] = useState<PendingWorklogItem[]>([]);
    const [selAllChk, setSelAllChk] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const selectedItemRef = useRef<PendingWorklogItem | null>(null);
    const selAllChkRef = useRef(selAllChk);
    selAllChkRef.current = selAllChk;

    const timerKey = useWorklogStore((s) => s.timerEntry?.key);
    const timerNeedsReload = useWorklogStore((s) => s.needReload);

    const gadgetHook = useBaseGadget(props, {
        title: GadgetTitle.PendingWorklog,
    });

    const { setIsLoading, performAction, addWorklog } = gadgetHook;
    const { $worklog, $userutils, $message } = inject('WorklogService', 'UserUtilsService', 'MessageService');
    const { resolveUploadOptions, mergeConfirmation } = useWorklogMerge();
    const columnLayout = useGadgetColumnLayout(props, gadgetHook);

    const refreshData = useCallback(async () => {
        setIsLoading(true);
        try {
            const result: PendingWorklogEntry[] = await $worklog.getPendingWorklogs();
            const selected = selAllChkRef.current;
            setWorklogs(
                result.map((w) => ({
                    ...w,
                    ticketUrl: $userutils.getTicketUrl(w.ticketNo) || '',
                    rowClass: getRowStatus(w),
                    displayDate: $userutils.formatDateTime(w.dateStarted),
                    selected,
                    timeSpent: formatTs(w.overrideTimeSpent || w.timeSpent),
                })),
            );
            setLoadError(null);
        } catch (err: unknown) {
            console.error('Failed to load pending worklogs:', err);
            setLoadError(getErrorMessage(err, loadErrorMessage));
        } finally {
            setIsLoading(false);
        }
    }, [$worklog, $userutils, setIsLoading]);

    useEffect(() => {
        refreshData();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const handler = (action: any) => {
            if (
                action?.type === GadgetActionType.AddWorklog ||
                action?.type === GadgetActionType.DeletedWorklog ||
                action?.type === GadgetActionType.WorklogModified
            ) {
                refreshData();
            }
        };
        dashboardEventEmitter.on('change', handler);
        return () => {
            dashboardEventEmitter.removeListener('change', handler);
        };
    }, [refreshData]);

    const selectRowItem = useCallback((item: PendingWorklogItem) => {
        setWorklogs((prev) => prev.map((w) => (w.id === item.id ? { ...w, selected: !w.selected } : w)));
    }, []);

    const selectAll = useCallback((e: { value: boolean }) => {
        const checked = e.value;
        setSelAllChk(checked);
        setWorklogs((prev) => prev.map((w) => ({ ...w, selected: checked })));
    }, []);

    const editWorklogObj = useCallback(
        (copy?: boolean) => {
            if (!selectedItemRef.current) return;
            const newObj = { ...selectedItemRef.current, copy };
            addWorklog(newObj);
        },
        [addWorklog],
    );

    const uploadWorklog = useCallback(
        async (target: HTMLElement, items?: PendingWorklogItem[]) => {
            if (!items) {
                items = worklogs.filter((w) => w.selected);
            }
            const ids = items.map((w) => w.id);
            if (ids.length === 0) {
                $message.info('Select the worklogs to be uploaded!');
                return;
            }

            const uploadOptions = await resolveUploadOptions(ids, target);
            if (!uploadOptions) {
                return;
            }

            setIsLoading(true);
            try {
                await $worklog.uploadWorklogs(ids, false, uploadOptions);
                performAction(GadgetActionType.WorklogModified);
            } catch (err: unknown) {
                console.error('Failed to upload worklogs:', err);
                $message.error(getErrorMessage(err, uploadErrorMessage), 'Upload failed');
            } finally {
                refreshData();
            }
        },
        [worklogs, $worklog, $message, setIsLoading, performAction, refreshData, resolveUploadOptions],
    );

    const deleteWorklog = useCallback(
        (items?: PendingWorklogItem[]) => {
            if (!items) {
                items = worklogs.filter((w) => w.selected);
            }
            const ids = items.map((w) => w.id);
            if (ids.length === 0) {
                $message.info('Select the worklogs to be deleted!');
                return;
            }

            Dialog.confirmDelete('Are you sure to delete the selected worklog(s)?', 'Confirm delete worklog(s)').then(async () => {
                setIsLoading(true);
                try {
                    await $worklog.deleteWorklogs(ids);
                    performAction(GadgetActionType.DeletedWorklog);
                } catch (err: unknown) {
                    console.error('Failed to delete worklogs:', err);
                    $message.error(getErrorMessage(err, deleteErrorMessage), 'Delete failed');
                } finally {
                    await refreshData();
                }
            });
        },
        [worklogs, $worklog, $message, setIsLoading, refreshData, performAction],
    );

    const showContext = useCallback(
        (e: React.MouseEvent, b: PendingWorklogItem) => {
            selectedItemRef.current = b;
            const target = e.currentTarget as HTMLElement;
            showContextMenu(e, [
                { label: 'Select worklog', icon: 'fa fa-check-square', command: () => selectRowItem(b) },
                { label: 'Edit worklog', icon: 'fa fa-edit', command: () => editWorklogObj() },
                { label: 'Copy worklog', icon: 'fa fa-copy', command: () => editWorklogObj(true) },
                { label: 'Upload worklog', icon: 'fa fa-upload', command: () => uploadWorklog(target, [b]) },
                { label: 'Delete worklog', icon: 'fa fa-trash', command: () => deleteWorklog([b]) },
            ]);
        },
        [selectRowItem, editWorklogObj, uploadWorklog, deleteWorklog],
    );

    const customActions = useMemo(
        () => (
            <>
                <Button
                    layout="plain"
                    leftIcon={<i className="fa fa-upload" />}
                    onClick={(e) => uploadWorklog(e.currentTarget)}
                    title="Upload selected worklogs"
                    size="sm"
                />
                <Button
                    layout="plain"
                    leftIcon={<i className="fa fa-trash" />}
                    onClick={() => deleteWorklog()}
                    title="Delete selected worklogs"
                    size="sm"
                />
            </>
        ),
        [uploadWorklog, deleteWorklog],
    );

    const hint = (
        <ul className="gadget-hint">
            <li>List of worklog entries created and yet to be uploaded to Jira are shown here</li>
            <li>You can upload, edit or delete the entries from here or from worklog calendar</li>
        </ul>
    );

    return (
        <GadgetContainer {...props} gadgetHook={gadgetHook} refreshData={refreshData} customActions={customActions} hint={hint}>
            {loadError && (
                <GadgetAlert
                    action={<Button label="Retry" size="sm" layout="outlined" leftIcon={<i className="fa fa-refresh" />} onClick={refreshData} />}
                >
                    {loadError}
                </GadgetAlert>
            )}
            <ScrollableTable dataset={worklogs} exportSheetName="Pending worklogs" resizableColumns reorderableColumns {...columnLayout}>
                <THead>
                    <TRow>
                        <Column className="w-10 min-w-10" noExport>
                            <Checkbox checked={selAllChk} onChange={selectAll} />
                        </Column>
                        <Column id="ticketNo" sortBy="ticketNo">Ticket No</Column>
                        <Column id="summary" sortBy="summary">Summary</Column>
                        <Column id="assignee" sortBy="assignee">Assignee</Column>
                        <Column id="dateStarted" sortBy="dateStarted">Log Time</Column>
                        <Column id="timeSpent" sortBy="timeSpent">Time Spent</Column>
                        <Column id="description">Description</Column>
                    </TRow>
                </THead>
                <TBody>
                    {(b: PendingWorklogItem) => (
                        <TRow key={b.id} onContextMenu={(e) => showContext(e, b)} className={b.rowClass} data-test-id={b.ticketNo}>
                            <td>
                                {b.selected ? (
                                    <Checkbox checked onChange={() => selectRowItem(b)} />
                                ) : (
                                    <i className="fa fa-ellipsis-v cursor-pointer" onClick={(e) => showContext(e, b)} />
                                )}
                            </td>
                            <td key="ticketNo">
                                <ProjectColorDot ticketNo={b.ticketNo} className="mr-1.5" />
                                <Link href={b.ticketUrl} className="link strike">
                                    {b.ticketNo}
                                </Link>
                            </td>
                            <td key="summary">{b.summary}</td>
                            <td key="assignee">{b.assignee}</td>
                            <td key="dateStarted">{b.displayDate}</td>
                            <td key="timeSpent">{b.timeSpent}</td>
                            <td key="description">{b.description}</td>
                        </TRow>
                    )}
                </TBody>
                <NoDataRow span={7}>No worklog pending to be uploaded!</NoDataRow>
            </ScrollableTable>
            <ChangeTracker
                key={timerKey}
                enabled={!gadgetHook.isLoading && timerNeedsReload}
                onChange={refreshData}
            />
            {mergeConfirmation}
        </GadgetContainer>
    );
}
