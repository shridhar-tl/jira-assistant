import { usePivotStore } from '../../../store/pivot-store';

import ParameterControl from './ParameterControl';

export default function ParameterFields() {
    const paramKeys = usePivotStore(({ parameters }) => Object.keys(parameters), true);

    return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {paramKeys.map((paramKey) => (
                <ParameterField key={paramKey} paramKey={paramKey} />
            ))}
        </div>
    );
}

function ParameterField({ paramKey }: { paramKey: string }) {
    const name = usePivotStore(({ parameters }) => parameters[paramKey]?.name);

    return (
        <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-xs font-semibold text-(--text-secondary)">{name}</span>
            <ParameterControl paramKey={paramKey} />
        </div>
    );
}
