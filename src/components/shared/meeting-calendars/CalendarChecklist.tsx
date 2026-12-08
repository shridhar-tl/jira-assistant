import { Checkbox } from '@components';

import type { CalendarInfo } from '@types';

interface CalendarChecklistProps {
    calendars: CalendarInfo[];
    selected: string[];
    onChange: (selected: string[]) => void;
}

export default function CalendarChecklist({ calendars, selected, onChange }: CalendarChecklistProps) {
    const toggle = (id: string, checked: boolean) => onChange(checked ? [...selected, id] : selected.filter((s) => s !== id));

    return (
        <ul className="space-y-2">
            {calendars.map(({ id, name, color, isDefault }) => (
                <li key={id} className="flex items-center gap-2 min-w-0">
                    <Checkbox checked={selected.includes(id)} onChange={(e) => toggle(id, e.value)} label={name} className="min-w-0 truncate" />
                    {color && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />}
                    {isDefault && (
                        <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide px-1.5 py-0.5 rounded bg-(--bg-secondary) text-(--text-secondary)">
                            Default
                        </span>
                    )}
                </li>
            ))}
        </ul>
    );
}
