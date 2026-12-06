import { memo, useCallback, useEffect, useRef, useState } from 'react';

import { inject } from '@services';

import { getErrorMessage } from '@utils';

import { GadgetActionType } from '@constants';

import { Column, NoDataRow, ScrollableTable, TBody, THead, TRow } from '../components/shared/ScrollableTable';
import { Image } from '../controls';
import { TicketDisplay, type TicketDisplayHandle } from '../display-controls';

import { GadgetContainer, useBaseGadget, useGadgetColumnLayout, type BaseGadgetProps } from './BaseGadget';
import { GadgetTitle } from './constants';

interface TicketItem {
    ticketNo: string;
    ticketUrl?: string;
    issuetype: string;
    issuetypeIcon: string;
    summary: string;
    reporter: string;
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
}

interface TicketRowProps {
    ticket: TicketItem;
    onAddWorklog: (ticketNo: string) => void;
    onBookmark: () => void;
}

const TicketRow = memo(function TicketRow({ ticket: b, onAddWorklog, onBookmark }: TicketRowProps) {
    const ticketRef = useRef<TicketDisplayHandle>(null);
    const showContext = useCallback((e: React.MouseEvent) => ticketRef.current?.showContext(e), []);

    return (
        <TRow onContextMenu={showContext} data-test-id={b.ticketNo}>
            <TicketDisplay key="ticketNo" ref={ticketRef} value={b.ticketNo} url={b.ticketUrl} onAddWorklog={onAddWorklog} onBookmark={onBookmark} />
            <td key="issuetype">
                <Image src={b.issuetypeIcon} />
                {b.issuetype}
            </td>
            <td key="summary">{b.summary}</td>
            <td key="reporter">{b.reporter}</td>
            <td key="priority">
                <Image src={b.priorityIcon} />
                {b.priority}
            </td>
            <td key="status">
                <Image src={b.statusIcon} />
                {b.status}
            </td>
            <td key="resolution">
                {b.resolutionIcon && <Image src={b.resolutionIcon} />}
                {b.resolution}
            </td>
            <td key="created">{b.created}</td>
            <td key="updated">{b.updated}</td>
        </TRow>
    );
});

const loadTicketsErrorMessage = 'Unable to load the open tickets. Look at console log for more details';

export default function MyOpenTickets(props: BaseGadgetProps) {
    const [ticketList, setTicketList] = useState<TicketItem[]>([]);

    const gadgetHook = useBaseGadget(props, {
        title: GadgetTitle.OpenTicket,
    });

    const { setIsLoading, performAction } = gadgetHook;
    const columnLayout = useGadgetColumnLayout(props, gadgetHook);

    const addWorklogOn = useCallback(
        (ticketNo: string) => {
            performAction(GadgetActionType.AddWorklog, { ticketNo });
        },
        [performAction],
    );

    const bookmarkAdded = useCallback(() => {
        performAction(GadgetActionType.TicketBookmarked);
    }, [performAction]);

    const refreshData = useCallback(
        (refresh?: boolean) => {
            setIsLoading(true);
            const { $jira, $userutils, $message } = inject('JiraService', 'UserUtilsService', 'MessageService');

            $jira
                .getOpenTickets(refresh)
                .then((result: any[]) => {
                    const tickets = result.map((t: any) => {
                        const fields = t.fields;
                        return {
                            ticketNo: t.key,
                            ticketUrl: $userutils.getTicketUrl(t.key),
                            issuetypeIcon: (fields.issuetype || {}).iconUrl,
                            issuetype: (fields.issuetype || {}).name,
                            summary: fields.summary,
                            reporter: (fields.reporter || {}).displayName,
                            priorityIcon: (fields.priority || {}).iconUrl,
                            priority: (fields.priority || {}).name,
                            statusIcon: (fields.status || {}).iconUrl,
                            status: (fields.status || {}).name,
                            resolutionIcon: (fields.resolution || {}).iconUrl,
                            resolution: (fields.resolution || {}).name,
                            createdSortable: fields.created,
                            updatedSortable: fields.updated,
                            created: $userutils.formatDateTime(fields.created),
                            updated: $userutils.formatDateTime(fields.updated),
                        };
                    });
                    setTicketList(tickets);
                })
                .catch((err: unknown) => {
                    console.error('Error loading open tickets:', err);
                    $message.error(getErrorMessage(err, loadTicketsErrorMessage), 'Open tickets');
                })
                .finally(() => setIsLoading(false));
        },
        [setIsLoading],
    );

    useEffect(() => {
        refreshData();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const hint = (
        <ul className="gadget-hint">
            <li>By default, unresolved ticket list assigned to you are shown in this gadget</li>
            <li>You can control the list of tickets to be shown, by editing "Open tickets JQL" in Advanced Settings</li>
            <li>Right click on any ticket to start time tracking or see more options</li>
        </ul>
    );

    return (
        <GadgetContainer
            {...props}
            gadgetHook={gadgetHook}
            refreshData={() => refreshData(true)}
            hint={hint}
        >
            <ScrollableTable dataset={ticketList} exportSheetName="My open tickets" resizableColumns reorderableColumns {...columnLayout}>
                <THead>
                    <TRow>
                        <Column id="ticketNo" sortBy="ticketNo">Ticket No</Column>
                        <Column id="issuetype" sortBy="issuetype">Type</Column>
                        <Column id="summary" sortBy="summary">Summary</Column>
                        <Column id="reporter" sortBy="reporter">Reporter</Column>
                        <Column id="priority" sortBy="priority">Priority</Column>
                        <Column id="status" sortBy="status">Status</Column>
                        <Column id="resolution" sortBy="resolution">Resolution</Column>
                        <Column id="created" sortBy="createdSortable">Created</Column>
                        <Column id="updated" sortBy="updatedSortable">Updated</Column>
                    </TRow>
                </THead>
                <TBody>
                    {(b: TicketItem) => <TicketRow key={b.ticketNo} ticket={b} onAddWorklog={addWorklogOn} onBookmark={bookmarkAdded} />}
                </TBody>
                <NoDataRow span={9}>No open tickets were assigned to you. Enjoy your day!</NoDataRow>
            </ScrollableTable>
        </GadgetContainer>
    );
}
