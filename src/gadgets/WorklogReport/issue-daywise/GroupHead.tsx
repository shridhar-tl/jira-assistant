import { Fragment } from 'react';

import { Column, THead, TRow } from '../../../components/shared';
import { useWorklogStore } from '../datastore';
import { DatesList, issueDetailsColumnId, WeeksList } from '../userdaywise/shared';

interface GroupHeadProps {
    additionalCols?: any[];
    boardId?: string;
    costView?: boolean;
}

export default function GroupHead({ additionalCols, boardId, costView }: GroupHeadProps) {
    const state = useWorklogStore();
    const { timeframeType } = state;

    const useSprint = timeframeType === '1';
    const sprintsList = useSprint ? state[`sprintsList_${boardId}`] : undefined;

    return (
        <THead>
            <TRow className="data-center pad-min auto-wrap">
                <Column id={issueDetailsColumnId} style={{ minWidth: 380 }} rowSpan={2}>
                    Issue details
                </Column>
                {additionalCols?.map((f) => (
                    <Column key={f.key} id={f.key} rowSpan={2}>
                        {f.name}
                    </Column>
                ))}
                {useSprint &&
                    sprintsList?.map((s: any) => (
                        <Fragment key={s.id}>
                            <WeeksList sprint={s} />
                            <th rowSpan={2}>Sprint Total</th>
                        </Fragment>
                    ))}
                {!useSprint && <WeeksList />}
                {!costView && <th style={{ minWidth: 50, maxWidth: 100 }} rowSpan={2}>Total Hours</th>}
                {costView && <th style={{ minWidth: 50, maxWidth: 100 }} rowSpan={2}>Total Cost</th>}
            </TRow>
            <tr className="pad-min auto-wrap">
                {useSprint && sprintsList?.map(({ id }: any) => <DatesList key={id} sprintId={id} />)}
                {!useSprint && <DatesList />}
            </tr>
        </THead>
    );
}
