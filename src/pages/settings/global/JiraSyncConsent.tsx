interface JiraSyncConsentProps {
    host: string;
}

const consentPoints = [
    {
        title: 'What is stored',
        text: 'Settings, advanced settings, dashboards, saved reports, user groups (including the names and email addresses of their members) and page preferences of this instance.',
    },
    {
        title: 'What is never stored',
        text: 'Passwords, API tokens, OAuth tokens and calendar credentials. Worklogs and other data that are not settings stay only on this device.',
    },
    {
        title: 'Who can see it',
        text: 'It is not shown anywhere in Jira, but Jira administrators can read it through the Jira REST API or the Jira database. Do not turn this on if your organization does not allow apps to store data in Jira.',
    },
    {
        title: 'When devices have different settings',
        text: 'For each setting and report, the most recent change wins. A change made on one device wins over a deletion made on another. Default values of a new installation never replace your settings.',
    },
];

export default function JiraSyncConsent({ host }: JiraSyncConsentProps) {
    return (
        <div className="space-y-3 text-[13px] text-primary">
            <p>
                Jira Assistant will store the settings of this instance in your Jira user profile on <b>{host}</b>, as Jira user properties.
                They are kept in sync on every device and browser where you use Jira Assistant with this Jira account, and are restored when
                you reinstall Jira Assistant.
            </p>
            <ul className="space-y-2">
                {consentPoints.map(({ title, text }) => (
                    <li key={title}>
                        <p className="font-semibold">{title}</p>
                        <p className="text-secondary">{text}</p>
                    </li>
                ))}
            </ul>
            <p className="text-secondary">
                You can turn this off at any time from Advanced Settings, and choose to delete the settings stored in Jira.
            </p>
        </div>
    );
}
