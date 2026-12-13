import { lazy, Suspense } from 'react';

import type { PivotReportGadgetProps } from './PivotReportGadget';

const PivotReportGadget = lazy(() => import('./PivotReportGadget'));

export default function PivotReportGadgetLoader(props: PivotReportGadgetProps) {
    return (
        <Suspense fallback={null}>
            <PivotReportGadget {...props} />
        </Suspense>
    );
}
