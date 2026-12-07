import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useWorklogStore } from '@/stores/worklog-store';

import { inject } from '@services';

import { Button, Checkbox, ProjectColorDot, showContextMenu, type ContextMenuItemInput } from '@components';

import { getErrorMessage } from '@utils';

import { GadgetActionType } from '@constants';


import { Column, NoDataRow, ScrollableTable, TBody, THead, TRow } from '../components/shared/ScrollableTable';
import { Image } from '../controls';
import Link from '../controls/Link';
import AddBookmark from '../dialogs/AddBookmark';
import { Dialog } from '../dialogs/CommonDialog';
import { getRowStatus } from '../services/utils-service';

import { GadgetContainer, dashboardEventEmitter, useBaseGadget, useGadgetColumnLayout, type BaseGadgetProps } from './BaseGadget';
import { GadgetTitle } from './constants';

interface BookmarkItem {
    ticketNo: string;
    summary: string;
    assigneeName: string;
    reporterName: string;
    issuetype: string;
    issuetypeIcon: string;
    priority: string;
    priorityIcon: string;
    status: string;
    statusIcon: string;
    resolution: string;
    resolutionIcon: string;
    created: string;
    createdSortable: string;
    updated: string;
    updatedSortable: string;
    ticketUrl: string;
    selected: boolean;
    rowClass: string;
}

const loadBookmarksErrorMessage = 'Unable to load the bookmarks. Look at console log for more details';
const removeBookmarksErrorMessage = 'Unable to remove the selected bookmarks. Look at console log for more details';

export default function MyBookmarks(props: BaseGadgetProps) {
    const [bookmarksList, setBookmarksList] = useState<BookmarkItem[]>([]);
    const [selAllChk, setSelAllChk] = useState(false);
    const [showAddPopup, setShowAddPopup] = useState(false);
    const selectedTicketRef = useRef<BookmarkItem | null>(null);

    const getElapsedTimeInSecs = useWorklogStore((s) => s.getElapsedTimeInSecs);
    const startTimer = useWorklogStore((s) => s.startTimer);
    const pauseTimer = useWorklogStore((s) => s.pauseTimer);
    const resumeTimer = useWorklogStore((s) => s.resumeTimer);
    const stopTimer = useWorklogStore((s) => s.stopTimer);

    const gadgetHook = useBaseGadget(props, {
        title: GadgetTitle.Bookmarks,
    });

    const { setIsLoading, performAction } = gadgetHook;
    const columnLayout = useGadgetColumnLayout(props, gadgetHook);

    const refreshData = useCallback(() => {
        setIsLoading(true);
        setShowAddPopup(false);

        const { $bookmark, $userutils, $message } = inject('BookmarkService', 'UserUtilsService', 'MessageService');

        $bookmark
            .getBookmarks()
            .then((result: any[]) => {
                result.forEach((b) => {
                    b.ticketUrl = $userutils.getTicketUrl(b.ticketNo);
                    b.selected = false;
                    b.rowClass = getRowStatus(b);
                });

                setBookmarksList(result);
                setSelAllChk(false);
            })
            .catch((err: unknown) => {
                console.error('Error loading bookmarks:', err);
                $message.error(getErrorMessage(err, loadBookmarksErrorMessage), 'Bookmarks');
            })
            .finally(() => setIsLoading(false));
    }, [setIsLoading]);

    useEffect(() => {
        refreshData();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const handler = (action: any) => {
            if (action?.type === GadgetActionType.TicketBookmarked) {
                refreshData();
            }
        };
        dashboardEventEmitter.on('change', handler);
        return () => {
            dashboardEventEmitter.removeListener('change', handler);
        };
    }, [refreshData]);

    const selectTicket = useCallback((ticket: BookmarkItem) => {
        setBookmarksList((prev) => prev.map((b) => (b.ticketNo === ticket.ticketNo ? { ...b, selected: !b.selected } : b)));
    }, []);

    const selectAll = useCallback((e: { value: boolean }) => {
        const checked = e.value;
        setSelAllChk(checked);
        setBookmarksList((prev) => prev.map((b) => ({ ...b, selected: checked })));
    }, []);

    const deleteBookmark = useCallback(
        (ticketNo?: string) => {
            let ids: string[];
            if (ticketNo) {
                ids = [ticketNo];
            } else {
                ids = bookmarksList.filter((b) => b.selected).map((b) => b.ticketNo);
            }

            const { $bookmark, $message } = inject('BookmarkService', 'MessageService');

            if (ids.length === 0) {
                $message.info('Select the bookmarks to be deleted!');
                return;
            }

            Dialog.confirmDelete('Are you sure to delete the selected bookmark(s)?', 'Confirm delete bookmark(s)').then(() => {
                setIsLoading(true);
                $bookmark
                    .removeBookmark(ids)
                    .then((result: any[]) => setBookmarksList(result))
                    .catch((err: unknown) => {
                        console.error('Error removing bookmarks:', err);
                        $message.error(getErrorMessage(err, removeBookmarksErrorMessage), 'Bookmarks');
                    })
                    .finally(() => setIsLoading(false));
            });
        },
        [bookmarksList, setIsLoading],
    );

    const addWorklogOn = useCallback(
        (ticketNo: string) => {
            performAction(GadgetActionType.AddWorklog, { ticketNo });
        },
        [performAction],
    );

    const contextMenu = useMemo<ContextMenuItemInput[]>(
        () => [
            {
                label: 'Select Bookmark',
                icon: 'fa fa-check-square',
                command: () => selectedTicketRef.current && selectTicket(selectedTicketRef.current),
            },
            {
                label: 'Add worklog',
                icon: 'fa fa-clock',
                command: () => selectedTicketRef.current && addWorklogOn(selectedTicketRef.current.ticketNo),
            },
            {
                label: 'Delete Bookmark',
                icon: 'fa fa-trash',
                command: () => selectedTicketRef.current && deleteBookmark(selectedTicketRef.current.ticketNo),
            },
        ],
        [selectTicket, addWorklogOn, deleteBookmark],
    );

    const showContext = useCallback(
        (e: React.MouseEvent, b: BookmarkItem) => {
            selectedTicketRef.current = b;

            const menus = [...contextMenu];

            const result = getElapsedTimeInSecs();
            if (result?.key !== b.ticketNo) {
                menus.push({ label: 'Start timer', icon: 'fa fa-play', command: () => startTimer(b.ticketNo) });
            } else {
                if (result.isRunning) {
                    menus.push({ label: 'Pause timer', icon: 'fa fa-pause', command: pauseTimer });
                } else {
                    menus.push({ label: 'Resume timer', icon: 'fa fa-play', command: resumeTimer });
                }
                menus.push({ label: 'Stop timer', icon: 'fa fa-stop', command: stopTimer });
            }

            showContextMenu(e, menus);
        },
        [contextMenu, getElapsedTimeInSecs, startTimer, pauseTimer, resumeTimer, stopTimer],
    );

    const hideAddPopup = useCallback(
        (added?: boolean) => {
            if (added) {
                refreshData();
            } else {
                setShowAddPopup(false);
            }
        },
        [refreshData],
    );

    const customActions = useMemo(
        () => (
            <>
                <Button
                    layout="plain"
                    leftIcon={<i className="fa fa-plus" />}
                    onClick={() => setShowAddPopup(true)}
                    title="Add ticket to bookmarks"
                />
                <Button
                    layout="plain"
                    leftIcon={<i className="fa fa-trash" />}
                    onClick={() => deleteBookmark()}
                    title="Remove selected ticket(s) from bookmarks"
                />
            </>
        ),
        [deleteBookmark],
    );

    return (
        <GadgetContainer {...props} gadgetHook={gadgetHook} refreshData={refreshData} customActions={customActions}>
            <ScrollableTable dataset={bookmarksList} exportSheetName="My bookmarks" resizableColumns reorderableColumns {...columnLayout}>
                <THead>
                    <TRow>
                        <Column className="w-10 min-w-10" noExport>
                            <Checkbox checked={selAllChk} onChange={selectAll} />
                        </Column>
                        <Column id="ticketNo" sortBy="ticketNo">Ticket No</Column>
                        <Column id="issuetype" sortBy="issuetype">Type</Column>
                        <Column id="summary" sortBy="summary">Summary</Column>
                        <Column id="assignee" sortBy="assigneeName">Assignee</Column>
                        <Column id="reporter" sortBy="reporterName">Reporter</Column>
                        <Column id="priority" sortBy="priority">Priority</Column>
                        <Column id="status" sortBy="status">Status</Column>
                        <Column id="resolution" sortBy="resolution">Resolution</Column>
                        <Column id="created" sortBy="createdSortable">Created</Column>
                        <Column id="updated" sortBy="updatedSortable">Updated</Column>
                    </TRow>
                </THead>
                <TBody>
                    {(b: BookmarkItem) => (
                        <TRow key={b.ticketNo} data-test-id={b.ticketNo} onContextMenu={(e) => showContext(e, b)} className={b.rowClass}>
                            <td>
                                {b.selected ? (
                                    <Checkbox checked onChange={() => selectTicket(b)} />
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
                            <td key="issuetype">
                                {b.issuetypeIcon && <Image src={b.issuetypeIcon} />}
                                {b.issuetype}
                            </td>
                            <td key="summary">{b.summary}</td>
                            <td key="assignee">{b.assigneeName}</td>
                            <td key="reporter">{b.reporterName}</td>
                            <td key="priority">
                                {b.priorityIcon && <Image src={b.priorityIcon} />}
                                {b.priority}
                            </td>
                            <td key="status">
                                {b.statusIcon && <Image src={b.statusIcon} />}
                                {b.status}
                            </td>
                            <td key="resolution">
                                {b.resolutionIcon && <Image src={b.resolutionIcon} />}
                                {b.resolution}
                            </td>
                            <td key="created">{b.created}</td>
                            <td key="updated">{b.updated}</td>
                        </TRow>
                    )}
                </TBody>
                <NoDataRow span={11}>You have not yet bookmarked any tickets. Bookmark your frequently used tickets</NoDataRow>
            </ScrollableTable>
            {showAddPopup && <AddBookmark onHide={hideAddPopup} />}
        </GadgetContainer>
    );
}
