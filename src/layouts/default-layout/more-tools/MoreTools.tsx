import { memo, useCallback, useState } from 'react';

import { desktopMediaQuery, useMediaQuery } from '@/hooks';
import { openMoreTools, useMoreToolsHighlight, type MoreToolsOpenSource } from '@/stores/more-tools-store';

import SidebarFooterAction from '../SidebarFooterAction';

import MoreToolsCallout from './MoreToolsCallout';

interface MoreToolsProps {
    isHidden: boolean;
    onOpen: () => void;
}

function MoreTools({ isHidden, onOpen }: MoreToolsProps) {
    const [anchor, setAnchor] = useState<HTMLSpanElement | null>(null);
    const isHighlighted = useMoreToolsHighlight();
    const isDesktop = useMediaQuery(desktopMediaQuery);

    const showTools = useCallback(
        (source: MoreToolsOpenSource) => {
            openMoreTools(source);
            onOpen();
        },
        [onOpen],
    );
    const showFromSidebar = useCallback(() => showTools('sidebar'), [showTools]);
    const showFromCallout = useCallback(() => showTools('callout'), [showTools]);

    return (
        <span ref={setAnchor} className="inline-flex shrink-0" data-testid="more-tools">
            <SidebarFooterAction
                icon="fa-solid fa-table-cells-large"
                label="More tools"
                isHidden={isHidden}
                isHighlighted={isHighlighted}
                onClick={showFromSidebar}
                hasPopup
            />
            {isDesktop && !isHidden && <MoreToolsCallout target={anchor} onShow={showFromCallout} />}
        </span>
    );
}

export default memo(MoreTools);
