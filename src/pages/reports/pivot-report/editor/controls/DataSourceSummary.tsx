import { Button } from '@components';

import { usePivotStore } from '../../store/pivot-store';
import { sprintDataSource } from '../../types';

interface DataSourceSummaryProps {
    onEdit: () => void;
}

export default function DataSourceSummary({ onEdit }: DataSourceSummaryProps) {
    const { jql, isSprintSource, boardCount, sprintsOnRun } = usePivotStore(
        ({ definition: { jql, dataSourceType, sprintBoards, sprintsParameter } }) => ({
            jql: jql?.trim() || '',
            isSprintSource: dataSourceType === sprintDataSource,
            boardCount: sprintBoards.length,
            sprintsOnRun: !!sprintsParameter,
        }),
        true,
    );

    const sprintSummary = sprintsOnRun ? 'chosen while generating the report' : `of ${boardCount} agile board${boardCount === 1 ? '' : 's'}`;
    const label = isSprintSource ? `Sprints ${sprintSummary}` : 'JQL query';
    const detail = isSprintSource ? jql && `Filtered by: ${jql}` : jql || 'No JQL query provided';

    return (
        <div className="flex items-center gap-3 bg-(--bg-secondary) px-3 py-2 sm:px-4">
            <span className={`fa ${isSprintSource ? 'fa-flag-checkered' : 'fa-code'} text-(--text-secondary)`} />
            <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-xs font-semibold text-(--text-primary)">Issues from: {label}</span>
                {detail && (
                    <span className="truncate font-mono text-xs text-(--text-secondary)" title={detail}>
                        {detail}
                    </span>
                )}
            </div>
            <Button
                layout="outlined"
                size="sm"
                leftIcon={<span className="fa fa-pen" />}
                label="Edit source"
                onClick={onEdit}
                title="Change the JQL query or sprints used to pull the issues"
            />
        </div>
    );
}
