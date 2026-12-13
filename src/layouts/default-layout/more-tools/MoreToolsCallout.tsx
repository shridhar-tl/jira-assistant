import { useMemo } from 'react';

import { dismissMoreToolsHighlight, useMoreTools } from '@/stores/more-tools-store';

import { AvatarGroup, Button, OverlayPanel } from '@components';

interface MoreToolsCalloutProps {
    target: HTMLElement | null;
    onShow: () => void;
}

const maxLogos = 6;
const calloutText =
    'The developer of Jira Assistant also builds other free apps and tools for work and everyday life. Take a quick look whenever you like.';
const showIcon = <i className="fa-solid fa-arrow-right" />;

export default function MoreToolsCallout({ target, onShow }: MoreToolsCalloutProps) {
    const isVisible = useMoreTools((state) => state.isCalloutVisible);
    const products = useMoreTools((state) => state.products);

    const logos = useMemo(
        () =>
            products
                .filter((product) => product.icon)
                .slice(0, maxLogos)
                .map((product) => ({ src: product.icon, name: product.name, alt: product.name })),
        [products],
    );

    return (
        <OverlayPanel
            isOpen={isVisible && !!target}
            target={target}
            onClose={dismissMoreToolsHighlight}
            title="Discover more free tools"
            placement="topLeft"
            width={340}
            closeOnOutsideClick={false}
            autoFocus={false}
            className="more-tools-callout"
            footer={
                <div className="flex w-full justify-end gap-2">
                    <Button layout="plain" size="sm" label="Not now" onClick={dismissMoreToolsHighlight} />
                    <Button variant="primary" size="sm" label="Show me" rightIcon={showIcon} onClick={onShow} />
                </div>
            }
        >
            <div className="flex flex-col gap-3">
                {logos.length > 0 && <AvatarGroup items={logos} size="md" shape="rounded" overlap={6} ariaLabel="Tools by the developer" />}
                <p className="m-0 text-sm leading-relaxed text-(--text-secondary)">{calloutText}</p>
            </div>
        </OverlayPanel>
    );
}
