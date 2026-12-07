import { Alert } from '@components';

import { formatSecs } from '../../services/utils-service';

import { useWorklogStore } from './datastore';

export default function PendingWorklogsNotice() {
    const { pendingSummary } = useWorklogStore();

    if (!pendingSummary) {
        return null;
    }

    const { count, totalSecs } = pendingSummary;

    return (
        <Alert
            type="warning"
            variant="left-accent"
            size="sm"
            className="m-2"
            data-testid="pending-worklogs-notice"
            description={
                <>
                    This report includes <strong>{formatSecs(totalSecs)}</strong> from {count} worklog{count === 1 ? '' : 's'} not yet
                    uploaded to Jira.
                </>
            }
        />
    );
}
