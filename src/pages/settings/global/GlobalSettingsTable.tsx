import classNames from 'classnames';

import { isPluginBuild } from '@/constants/build-info';
import { SystemUserId } from '@/constants/common';
import config from '@/customize';

import { Checkbox, Tag, TextArea, TextInput } from '@components';

import { getHostFromUrl } from '@utils/helpers';

import { defaultSettings } from '@constants/settings';

import JiraSyncCell from './JiraSyncCell';

const allowJiraUpdates = config.features?.header?.jiraUpdates !== false;
const allowWebVersion = config.features.common.allowWebVersion !== false;
const allowAnalytics = config.features.common.analytics !== false;
const showDevUpdates = config.features.header.devUpdates !== false;
const isMultiInstance = !isPluginBuild;

interface UserSettings {
    id: number;
    userId: string;
    jiraUrl: string;
    email: string;
    lastLogin: Date;
    deleted?: boolean;
    openTicketsJQL?: string;
    suggestionJQL?: string;
    disableJiraUpdates?: boolean;
    jiraUpdatesJQL?: string;
    useWebVersion?: boolean;
    enableAnalyticsLogging?: boolean;
    enableExceptionLogging?: boolean;
    disableDevNotification?: boolean;
    allowLocalJAOrigin?: boolean;
    [key: string]: any;
}

interface GlobalSettingsTableProps {
    users: UserSettings[];
    intgUsers: UserSettings[];
    formatDate: (date: Date) => string;
    setValue: (value: any, field: string, user: UserSettings) => void;
    toggleDelete: (user: UserSettings) => void;
    isExtnConnected: boolean;
}

export type { UserSettings };

export default function GlobalSettingsTable({
    users,
    intgUsers,
    formatDate,
    setValue,
    toggleDelete,
    isExtnConnected,
}: GlobalSettingsTableProps) {
    const columnUsers = isMultiInstance ? users : intgUsers;

    return (
        <div className="rounded-lg overflow-hidden bg-(--bg-primary) border border-(--border-primary) shadow-(--shadow-sm)">
            <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                    <thead>
                        <tr className="border-b border-(--border-primary) bg-(--bg-tertiary)">
                            <th className="text-left p-3 font-semibold min-w-58 text-primary">Setting</th>
                            {isMultiInstance ? (
                                <>
                                    <th className="text-left p-3 font-semibold min-w-65 max-w-70 text-primary">Default</th>
                                    {intgUsers.map((u) => (
                                        <th key={u.id} className="text-left p-3 font-semibold min-w-100 text-primary">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate">{getHostFromUrl(u.jiraUrl)}</span>
                                                <button
                                                    className={classNames(
                                                        'shrink-0 w-6 h-6 rounded flex items-center justify-center cursor-pointer transition-colors',
                                                        u.deleted ? 'text-blue-600 hover:bg-blue-50' : 'text-red-500 hover:bg-red-50',
                                                    )}
                                                    title={u.deleted ? 'Undo delete' : 'Delete this integration'}
                                                    onClick={() => toggleDelete(u)}
                                                >
                                                    <span className={classNames('fa text-[11px]', u.deleted ? 'fa-undo' : 'fa-trash')} />
                                                </button>
                                            </div>
                                        </th>
                                    ))}
                                </>
                            ) : (
                                <th className="text-left p-3 font-semibold min-w-100 text-primary">Value</th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {isMultiInstance && (
                            <>
                                <SettingsRow label="Integrated on" defaultValue="N/A">
                                    {intgUsers.map((u) => (
                                        <td key={u.id} className="p-3 text-secondary">
                                            {formatDate(u.lastLogin)}
                                        </td>
                                    ))}
                                </SettingsRow>

                                <SettingsRow label="Jira Server URL" defaultValue="N/A">
                                    {intgUsers.map((u) => (
                                        <td key={u.id} className="p-3">
                                            <TextInput
                                                placeholder="e.g. https://jira.company.com"
                                                value={u.jiraUrl?.toString()}
                                                onChange={(e) => setValue(e.value, 'jiraUrl', u)}
                                                disabled={u.deleted}
                                                className="w-full"
                                            />
                                        </td>
                                    ))}
                                </SettingsRow>

                                <SettingsRow label="Jira User ID" defaultValue="N/A">
                                    {intgUsers.map((u) => (
                                        <td key={u.id} className="p-3">
                                            <TextInput
                                                placeholder="User ID"
                                                value={u.userId}
                                                onChange={(e) => setValue(e.value, 'userId', u)}
                                                disabled={u.deleted}
                                                className="w-full"
                                            />
                                        </td>
                                    ))}
                                </SettingsRow>

                                <SettingsRow label="Email ID" defaultValue="N/A">
                                    {intgUsers.map((u) => (
                                        <td key={u.id} className="p-3">
                                            <TextInput
                                                placeholder="Email"
                                                value={u.email}
                                                onChange={(e) => setValue(e.value, 'email', u)}
                                                disabled={u.deleted}
                                                className="w-full"
                                            />
                                        </td>
                                    ))}
                                </SettingsRow>
                            </>
                        )}

                        <SettingsRow
                            label={
                                <span className="inline-flex items-center gap-1.5 flex-wrap">
                                    Sync settings through Jira
                                    <Tag size="xs" color="warning" variant="soft">
                                        Beta
                                    </Tag>
                                </span>
                            }
                            defaultValue="Off"
                        >
                            {intgUsers.map((u) => (
                                <td key={u.id} className="p-3 align-top">
                                    <JiraSyncCell user={u} formatDate={formatDate} />
                                </td>
                            ))}
                        </SettingsRow>

                        <SettingsRow label="Open tickets JQL">
                            {columnUsers.map((u) => (
                                <td key={u.id} className="p-3">
                                    {u.id === SystemUserId ? (
                                        <JqlDisplay value={defaultSettings.openTicketsJQL} />
                                    ) : (
                                        <JqlTextarea
                                            placeholder={defaultSettings.openTicketsJQL}
                                            value={u.openTicketsJQL || ''}
                                            onChange={(val) => setValue(val, 'openTicketsJQL', u)}
                                            disabled={u.deleted}
                                        />
                                    )}
                                </td>
                            ))}
                        </SettingsRow>

                        <SettingsRow label="Ticket suggestions JQL" defaultValue="N/A">
                            {intgUsers.map((u) => (
                                <td key={u.id} className="p-3">
                                    <JqlTextarea
                                        placeholder="Provide custom JQL used to filter issues for picker"
                                        value={u.suggestionJQL || ''}
                                        onChange={(val) => setValue(val, 'suggestionJQL', u)}
                                        disabled={u.deleted}
                                    />
                                </td>
                            ))}
                        </SettingsRow>

                        {allowJiraUpdates && (
                            <SettingsRow label="Disable Jira issue updates">
                                {columnUsers.map((u) => (
                                    <td key={u.id} className="p-3">
                                        <Checkbox
                                            checked={u.disableJiraUpdates}
                                            onChange={(e) => setValue(e.value, 'disableJiraUpdates', u)}
                                            disabled={u.deleted}
                                            label="Disable updates"
                                        />
                                    </td>
                                ))}
                            </SettingsRow>
                        )}

                        {allowJiraUpdates && (
                            <SettingsRow label="Jira updates JQL">
                                {columnUsers.map((u) => (
                                    <td key={u.id} className="p-3">
                                        {u.id === SystemUserId ? (
                                            <JqlDisplay value={defaultSettings.jiraUpdatesJQL} />
                                        ) : (
                                            <JqlTextarea
                                                placeholder={defaultSettings.jiraUpdatesJQL}
                                                value={u.jiraUpdatesJQL || ''}
                                                onChange={(val) => setValue(val, 'jiraUpdatesJQL', u)}
                                                disabled={u.disableJiraUpdates || u.deleted}
                                            />
                                        )}
                                    </td>
                                ))}
                            </SettingsRow>
                        )}

                        {allowWebVersion && !!users[0] && (
                            <SettingsRow label="Use Jira Assistant Web version">
                                <td colSpan={columnUsers.length} className="p-3">
                                    <Checkbox
                                        checked={users[0].useWebVersion}
                                        onChange={(e) => setValue(e.value, 'useWebVersion', users[0])}
                                        label="Always use web build with latest updates and fixes"
                                    />
                                </td>
                            </SettingsRow>
                        )}

                        {allowAnalytics && !!users[0] && (
                            <SettingsRow label="Enable usage tracking">
                                <td colSpan={columnUsers.length} className="p-3">
                                    <Checkbox
                                        checked={users[0].enableAnalyticsLogging !== false}
                                        onChange={(e) => setValue(e.value, 'enableAnalyticsLogging', users[0])}
                                        label="Help identify which features are used most (anonymous, Google Analytics)"
                                    />
                                </td>
                            </SettingsRow>
                        )}

                        {allowAnalytics && !!users[0] && (
                            <SettingsRow label="Enable exception tracking">
                                <td colSpan={columnUsers.length} className="p-3">
                                    <Checkbox
                                        checked={users[0].enableExceptionLogging !== false}
                                        onChange={(e) => setValue(e.value, 'enableExceptionLogging', users[0])}
                                        label="Help identify and fix errors (anonymous)"
                                    />
                                </td>
                            </SettingsRow>
                        )}

                        {showDevUpdates && !!users[0] && (
                            <SettingsRow label="Developer notifications">
                                <td colSpan={columnUsers.length} className="p-3">
                                    <Checkbox
                                        checked={users[0].disableDevNotification}
                                        onChange={(e) => setValue(e.value, 'disableDevNotification', users[0])}
                                        label="Disable important notifications from the developer"
                                    />
                                </td>
                            </SettingsRow>
                        )}

                        {isExtnConnected && !!users[0] && (
                            <SettingsRow label="Local development site">
                                <td colSpan={columnUsers.length} className="p-3">
                                    <Checkbox
                                        checked={users[0].allowLocalJAOrigin === true}
                                        onChange={(e) => setValue(e.value, 'allowLocalJAOrigin', users[0])}
                                        label="Allow https://local.jiraassistant.com to use this extension"
                                    />
                                    <p className="text-xs text-(--text-secondary) mt-1 ml-6">
                                        Only for developers running Jira Assistant locally. Keep this turned off otherwise.
                                    </p>
                                </td>
                            </SettingsRow>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

interface SettingsRowProps {
    label: React.ReactNode;
    defaultValue?: string;
    children: React.ReactNode;
}

function SettingsRow({ label, defaultValue, children }: SettingsRowProps) {
    return (
        <tr className="transition-colors border-b border-(--border-primary) hover:bg-(--bg-hover)">
            <td className="p-3 font-medium align-top text-[13px] text-primary">{label}</td>
            {isMultiInstance && defaultValue !== undefined && <td className="p-3 text-secondary">{defaultValue}</td>}
            {children}
        </tr>
    );
}

function JqlDisplay({ value }: { value: string }) {
    return (
        <div
            className="text-[11px] font-mono leading-relaxed text-secondary bg-(--bg-secondary) border border-(--border-primary) rounded px-2 py-1.5 wrap-break-word select-all cursor-default overflow-hidden"
            title="Default value (read-only)"
        >
            {value}
        </div>
    );
}

interface JqlTextareaProps {
    value: string;
    placeholder: string;
    onChange: (val: string) => void;
    disabled?: boolean;
}

function JqlTextarea({ value, placeholder, onChange, disabled }: JqlTextareaProps) {
    return (
        <TextArea
            className="w-full font-mono"
            size="sm"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.value)}
            disabled={disabled}
            rows={2}
        />
    );
}
