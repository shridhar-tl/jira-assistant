interface ReportErrorsSummaryProps {
    errors: string[];
}

export default function ReportErrorsSummary({ errors }: ReportErrorsSummaryProps) {
    return (
        <div className="m-3 rounded-lg border border-(--color-error) bg-(--bg-secondary) p-4 sm:m-4" role="alert">
            <div className="flex items-start gap-3">
                <span className="fa fa-circle-exclamation mt-0.5 text-(--color-error)" />
                <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-semibold text-(--text-primary)">Unable to generate the report</h2>
                    <p className="mt-1 text-xs text-(--text-secondary)">Fix the following in the report definition and try again.</p>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-(--text-primary)">
                        {errors.map((e, i) => (
                            <li key={i} className="whitespace-pre-wrap break-words">
                                {e}
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </div>
    );
}
