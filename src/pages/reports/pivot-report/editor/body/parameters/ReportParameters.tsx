import { useCallback } from 'react';

import { Button } from '@components';

import { getPivotState, usePivotStore, usePivotStoreApi } from '../../../store/pivot-store';
import type { ReportParameters as ReportParameterMap } from '../../../types';
import { generateReport } from '../../../viewer/generator';

import ParameterFields from './ParameterFields';

interface ReportParametersProps {
    onSubmit?: (parameters: ReportParameterMap) => void;
}

export default function ReportParameters({ onSubmit }: ReportParametersProps) {
    const store = usePivotStoreApi();
    const hasParameters = usePivotStore(({ parameters }) => Object.keys(parameters).length > 0);

    const submit = useCallback(() => {
        onSubmit?.(getPivotState(store).parameters);
        generateReport(store);
    }, [store, onSubmit]);

    if (!hasParameters) {
        return null;
    }

    return (
        <div className="m-3 rounded-lg border border-(--border-primary) bg-(--bg-secondary) p-4 sm:m-4">
            <div className="mb-4 flex items-center gap-2">
                <span className="fa fa-list-check text-(--primary-color)" />
                <strong className="text-sm text-(--text-primary)">Provide values for the report parameters</strong>
            </div>
            <ParameterFields />
            <div className="mt-4 flex sm:justify-end">
                <Button
                    leftIcon={<span className="fa fa-play" />}
                    onClick={submit}
                    className="w-full justify-center sm:w-auto"
                    label="Generate report"
                />
            </div>
        </div>
    );
}
