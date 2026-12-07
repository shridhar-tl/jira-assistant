import { useEffect, useState, type ComponentType } from 'react';

import { WorklogStoreProvider, type WorklogReportState } from './datastore';

export default function withWorklogStore<P extends object>(Component: ComponentType<P>, init: (props: P) => Promise<Partial<WorklogReportState>>) {
    return function WorklogStoreRoot(props: P) {
        const [initialState, setInitialState] = useState<Partial<WorklogReportState>>();

        useEffect(() => {
            init(props).then(setInitialState);
        }, []); // eslint-disable-line react-hooks/exhaustive-deps

        if (!initialState) {
            return null;
        }

        return (
            <WorklogStoreProvider init={initialState}>
                <Component {...props} />
            </WorklogStoreProvider>
        );
    };
}
