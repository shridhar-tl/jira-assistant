import { utilswareProductsUrl } from '@/constants/urls';
import type { UtilswareProduct, UtilswareProductFeature, UtilswareProductLink, UtilswareProductMedia } from '@/types/utilsware';

import { toSafeUrl } from './safe-url';
import { youtubeVideoIdPattern } from './youtube';

type JsonObject = Record<string, unknown>;

const ownProductId = 'jira-assistant';
const colorPattern = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const isObject = (value: unknown): value is JsonObject => typeof value === 'object' && value !== null && !Array.isArray(value);
const toText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const toUrl = (value: unknown): string | undefined => (typeof value === 'string' ? toSafeUrl(value) : undefined);
const toObjects = (value: unknown): JsonObject[] => (Array.isArray(value) ? value.filter(isObject) : []);
const toColor = (value: unknown): string => (colorPattern.test(toText(value)) ? toText(value) : '');
const isPresent = <T>(value: T | undefined): value is T => value !== undefined;

function parseMedia(media: JsonObject): UtilswareProductMedia | undefined {
    const alt = toText(media.alt);
    const caption = toText(media.caption) || undefined;
    if (media.type === 'youtube') {
        const videoId = toText(media.videoId);
        return youtubeVideoIdPattern.test(videoId) ? { type: 'youtube', videoId, alt, caption } : undefined;
    }

    const src = toUrl(media.src);
    if (!src || (media.type !== 'image' && media.type !== 'video')) {
        return undefined;
    }
    return { type: media.type, src, darkSrc: toUrl(media.darkSrc), poster: toUrl(media.poster), alt, caption };
}

function parseLink(link: JsonObject): UtilswareProductLink | undefined {
    const url = toUrl(link.url);
    const label = toText(link.label);
    return url && label ? { label, url, icon: toText(link.icon) } : undefined;
}

function parseFeature(feature: JsonObject): UtilswareProductFeature | undefined {
    const title = toText(feature.title);
    return title ? { title, description: toText(feature.description), icon: toText(feature.icon) } : undefined;
}

function parseProduct(product: JsonObject): UtilswareProduct | undefined {
    const id = toText(product.id);
    const name = toText(product.name);
    const pageUrl = toUrl(product.pageUrl);
    if (!id || !name || !pageUrl || id === ownProductId) {
        return undefined;
    }

    const website = isObject(product.website) ? product.website : undefined;
    const websiteUrl = toUrl(website?.url);

    return {
        id,
        name,
        tagline: toText(product.tagline),
        description: toText(product.description),
        category: toText(product.category),
        tags: Array.isArray(product.tags) ? product.tags.map(toText).filter(Boolean) : [],
        color: toColor(product.color),
        accentColor: toColor(product.accentColor),
        icon: toUrl(product.icon),
        isFree: product.isFree === true,
        pageUrl,
        website: websiteUrl ? { label: toText(website?.label) || `Visit ${name}`, url: websiteUrl } : undefined,
        media: toObjects(product.media).map(parseMedia).filter(isPresent),
        features: toObjects(product.features).map(parseFeature).filter(isPresent),
        installLinks: toObjects(product.installLinks).map(parseLink).filter(isPresent),
    };
}

export async function fetchUtilswareProducts(): Promise<UtilswareProduct[]> {
    const response = await fetch(utilswareProductsUrl, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) {
        throw new Error(`Unable to load the products of utilsware.com (${response.status})`);
    }
    const feed: unknown = await response.json();
    return isObject(feed) ? toObjects(feed.products).map(parseProduct).filter(isPresent) : [];
}
