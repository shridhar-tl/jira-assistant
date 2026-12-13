import type { UtilswareProduct, UtilswareProductLink, UtilswareProductMedia } from '@/types/utilsware';
import { BROWSER_NAME } from '@/utils/browsers';
import { getYoutubeEmbedUrl, getYoutubeThumbnailUrl } from '@/utils/youtube';

import type { ProductShowcaseItem, ProductShowcaseLink, ProductShowcaseMedia } from '@components';

interface CandidateLink extends UtilswareProductLink {
    primary?: boolean;
}

const maxLinks = 4;
const campaignParams: Record<string, string> = { utm_source: 'jira-assistant', utm_medium: 'more-tools' };
const fallbackLinkIcon = 'fa-solid fa-arrow-up-right-from-square';

const linkIcons: Record<string, string> = {
    chrome: 'fa-brands fa-chrome',
    edge: 'fa-brands fa-edge',
    firefox: 'fa-brands fa-firefox-browser',
    opera: 'fa-brands fa-opera',
    github: 'fa-brands fa-github',
    npm: 'fa-brands fa-npm',
    windows: 'fa-brands fa-windows',
    apple: 'fa-brands fa-apple',
    linux: 'fa-brands fa-linux',
    android: 'fa-brands fa-android',
    web: 'fa-solid fa-globe',
    demo: 'fa-solid fa-play',
    details: 'fa-solid fa-circle-info',
};

export function withCampaign(url: string): string {
    const target = new URL(url);
    Object.entries(campaignParams).forEach(([name, value]) => target.searchParams.set(name, value));
    return target.href;
}

const toShowcaseLink = ({ label, url, icon, primary }: CandidateLink): ProductShowcaseLink => ({
    label,
    href: withCampaign(url),
    icon: <i className={linkIcons[icon] ?? fallbackLinkIcon} />,
    primary,
});

function getLinks(product: UtilswareProduct): ProductShowcaseLink[] {
    const browserStore = product.installLinks.find((link) => link.icon === BROWSER_NAME);
    const candidates: CandidateLink[] = [
        ...(browserStore ? [{ ...browserStore, primary: true }] : []),
        ...(product.website ? [{ ...product.website, icon: 'web', primary: !browserStore }] : []),
        ...product.installLinks,
    ];

    const urls = new Set<string>([product.pageUrl]);
    const links: CandidateLink[] = [];
    for (const link of candidates) {
        if (!urls.has(link.url) && links.length < maxLinks - 1) {
            urls.add(link.url);
            links.push(link);
        }
    }

    return [...links, { label: 'Product details', url: product.pageUrl, icon: 'details' }].map(toShowcaseLink);
}

function toShowcaseMedia(media: UtilswareProductMedia, productName: string): ProductShowcaseMedia {
    const alt = media.alt || productName;
    if (media.type === 'youtube') {
        return {
            type: 'embed',
            src: getYoutubeEmbedUrl(media.videoId),
            poster: getYoutubeThumbnailUrl(media.videoId),
            alt,
            caption: media.caption,
        };
    }
    return { ...media, alt };
}

export function toShowcaseItems(products: UtilswareProduct[]): ProductShowcaseItem[] {
    return products.map((product) => ({
        id: product.id,
        name: product.name,
        tagline: product.tagline,
        description: product.description,
        category: product.category,
        logo: product.icon,
        color: product.color || undefined,
        accentColor: product.accentColor || undefined,
        badge: product.isFree ? 'Free' : undefined,
        tags: product.tags,
        media: product.media.map((media) => toShowcaseMedia(media, product.name)),
        features: product.features.map(({ title, description, icon }) => ({
            title,
            description: description || undefined,
            icon: icon || undefined,
        })),
        links: getLinks(product),
    }));
}
