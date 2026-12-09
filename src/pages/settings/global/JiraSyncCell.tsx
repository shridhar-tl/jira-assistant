import { useCallback, useEffect, useState } from 'react';

import { Dialog } from '@dialogs';
import classNames from 'classnames';

import type { JiraSyncState } from '@/services/jira-sync-service';

import { inject } from '@services';

import { Button, Checkbox } from '@components';

import { getHostFromUrl } from '@utils/helpers';

import type { UserSettings } from './GlobalSettingsTable';
import JiraSyncConsent from './JiraSyncConsent';

interface JiraSyncCellProps {
    user: UserSettings;
    formatDate: (date: Date) => string;
}

const refreshMessage = 'Refresh the page to see the settings from your other devices.';
const notSyncedMessage = 'Settings could not be synced now. They are synced again automatically in a few minutes.';

export default function JiraSyncCell({ user, formatDate }: JiraSyncCellProps) {
    const { $jiraSync, $session, $message } = inject('JiraSyncService', 'SessionService', 'MessageService');
    const [state, setState] = useState<JiraSyncState>();
    const [busy, setBusy] = useState(false);

    const isCurrent = user.id === $session.userId;
    const host = getHostFromUrl(user.jiraUrl);

    const loadState = useCallback(() => $jiraSync.getState(user.id).then(setState), [$jiraSync, user.id]);

    useEffect(() => {
        void loadState();
    }, [loadState]);

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        try {
            await action();
        } catch (err) {
            $message.error((err as Error).message, 'Settings sync');
        } finally {
            setBusy(false);
            await loadState();
        }
    };

    const turnOn = () => {
        const footer = (confirm: () => void, cancel: () => void) => (
            <>
                <Button variant="secondary" onClick={cancel} leftIcon={<i className="fa fa-times" />}>
                    Cancel
                </Button>
                <Button variant="primary" onClick={confirm} leftIcon={<i className="fa fa-check" />}>
                    Allow and turn on
                </Button>
            </>
        );

        Dialog.custom(<JiraSyncConsent host={host} />, 'Store settings in Jira', footer, { width: '560px' }).then(() =>
            run(async () => {
                const result = await $jiraSync.enable(user.id);
                if (!isCurrent) {
                    $message.success(`Settings sync is turned on. It starts the next time you use ${host}.`, 'Settings sync');
                } else {
                    $message.success(
                        result?.pulled ? `Settings sync is turned on. ${refreshMessage}` : 'Settings sync is turned on.',
                        'Settings sync',
                    );
                }
            }),
        );
    };

    const turnOff = () => {
        let deleteFromJira = false;
        const footer = (confirm: () => void, cancel: () => void) => (
            <>
                <Button variant="secondary" onClick={cancel} leftIcon={<i className="fa fa-times" />}>
                    Cancel
                </Button>
                {isCurrent && (
                    <Button
                        variant="danger"
                        onClick={() => {
                            deleteFromJira = true;
                            confirm();
                        }}
                        leftIcon={<i className="fa fa-trash" />}
                    >
                        Turn off and delete from Jira
                    </Button>
                )}
                <Button variant="primary" onClick={confirm} leftIcon={<i className="fa fa-check" />}>
                    Turn off
                </Button>
            </>
        );

        const message = (
            <div className="space-y-2 text-[13px]">
                <p>Settings of this device will no longer be synced with {host}. Settings on this device are retained.</p>
                {isCurrent ? (
                    <p>
                        Deleting the settings from Jira also turns off sync on your other devices. Their settings are retained on those
                        devices.
                    </p>
                ) : (
                    <p>To delete the settings stored in Jira, switch to this instance and turn off sync from there.</p>
                )}
            </div>
        );

        Dialog.custom(message, 'Turn off settings sync', footer, { width: '520px' }).then(() =>
            run(() => $jiraSync.disable(user.id, deleteFromJira)),
        );
    };

    const syncNow = () =>
        run(async () => {
            const result = await $jiraSync.syncNow();
            if (!result) {
                $message.info(notSyncedMessage, 'Settings sync');
                return;
            }
            $message.success(
                result.pulled ? `Settings are synced with Jira. ${refreshMessage}` : 'Settings are synced with Jira.',
                'Settings sync',
            );
        });

    let status = '';
    if (state?.enabled) {
        if (state.lastSync) {
            status = `Last synced: ${formatDate(new Date(state.lastSync))}`;
        } else {
            status = isCurrent ? 'Not synced yet' : 'Syncs the next time you use this instance';
        }
    }

    return (
        <div className="space-y-1.5">
            <Checkbox
                checked={!!state?.enabled}
                disabled={!state || busy || user.deleted}
                onChange={(e) => (e.value ? turnOn() : turnOff())}
                label="Store settings in Jira and sync across devices"
            />
            {!!status && <p className="text-[11px] text-secondary">{status}</p>}
            {!!state?.error && <p className="text-[11px] text-(--color-error)">{state.error}</p>}
            {state?.enabled && isCurrent && (
                <Button
                    size="sm"
                    variant="secondary"
                    onClick={syncNow}
                    disabled={busy || user.deleted}
                    leftIcon={<i className={classNames('fa fa-refresh', busy && 'fa-spin')} />}
                >
                    Sync now
                </Button>
            )}
        </div>
    );
}
