import { useCallback, useEffect, useMemo } from 'react';

import { UtilswareUrl } from '@/constants/urls';
import { closeMoreTools, initMoreTools, loadMoreToolsProducts, trackMoreToolsEvent, useMoreTools } from '@/stores/more-tools-store';

import { inject } from '@services';

import { Button, EmptyState, Modal, ProductShowcase, type ProductShowcaseItem, type ProductShowcaseLink } from '@components';

import { toShowcaseItems, withCampaign } from './more-tools-items';

const introText =
    'Jira Assistant is built and maintained by an independent developer. These free tools come from the same developer, and one of them might make your day easier too.';

const showcaseLabels = {
    catalog: 'All tools',
    back: 'All tools',
    previous: 'Previous tool',
    next: 'Next tool',
    morePrefix: 'More tools to explore',
    loading: 'Loading tools',
    empty: 'No tools to show right now',
};

const siteIcon = <i className="fa-solid fa-arrow-up-right-from-square" />;

function openUrl(url: string) {
    const { $jaBrowserExtn } = inject('AppBrowserService');
    $jaBrowserExtn.openTab(url);
}

function openSite() {
    openUrl(withCampaign(UtilswareUrl));
    trackMoreToolsEvent('More tools: Site opened');
}

function trackToolView(id: string | null) {
    if (id) {
        trackMoreToolsEvent('More tools: Tool viewed', id);
    }
}

export default function MoreToolsDialog() {
    const isOpen = useMoreTools((state) => state.isOpen);
    const loadState = useMoreTools((state) => state.loadState);
    const products = useMoreTools((state) => state.products);

    useEffect(() => initMoreTools(), []);
    const items = useMemo(() => toShowcaseItems(products), [products]);

    const openLink = useCallback((link: ProductShowcaseLink, item: ProductShowcaseItem, event: React.MouseEvent<HTMLAnchorElement>) => {
        event.preventDefault();
        openUrl(link.href);
        trackMoreToolsEvent('More tools: Link opened', `${item.id}: ${link.label}`);
    }, []);

    return (
        <Modal isOpen={isOpen} onClose={closeMoreTools} title="More tools from the Jira Assistant developer" size="xl">
            <div className="flex flex-col gap-5" data-testid="more-tools-dialog">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="m-0 max-w-2xl text-sm leading-relaxed text-(--text-secondary)">{introText}</p>
                    <Button
                        layout="outlined"
                        size="sm"
                        label="Visit utilsware.com"
                        rightIcon={siteIcon}
                        onClick={openSite}
                        className="shrink-0 self-start sm:self-auto"
                    />
                </div>
                {loadState === 'failed' ? (
                    <EmptyState
                        variant="error"
                        title="Unable to load the tools"
                        description="Check your internet connection and try again."
                        action={{ label: 'Try again', onClick: loadMoreToolsProducts }}
                    />
                ) : (
                    <ProductShowcase
                        items={items}
                        loading={loadState !== 'loaded'}
                        headingLevel={3}
                        labels={showcaseLabels}
                        ariaLabel="Tools by the Jira Assistant developer"
                        onLinkClick={openLink}
                        onSelectedChange={trackToolView}
                    />
                )}
            </div>
        </Modal>
    );
}
