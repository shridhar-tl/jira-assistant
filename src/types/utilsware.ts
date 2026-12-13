export interface UtilswareProductFile {
    type: 'image' | 'video';
    src: string;
    darkSrc?: string;
    poster?: string;
    alt: string;
    caption?: string;
}

export interface UtilswareProductYoutubeVideo {
    type: 'youtube';
    videoId: string;
    alt: string;
    caption?: string;
}

export type UtilswareProductMedia = UtilswareProductFile | UtilswareProductYoutubeVideo;

export interface UtilswareProductLink {
    label: string;
    url: string;
    icon: string;
}

export interface UtilswareProductFeature {
    title: string;
    description: string;
    icon: string;
}

export interface UtilswareProduct {
    id: string;
    name: string;
    tagline: string;
    description: string;
    category: string;
    tags: string[];
    color: string;
    accentColor: string;
    icon?: string;
    isFree: boolean;
    pageUrl: string;
    website?: { label: string; url: string };
    media: UtilswareProductMedia[];
    features: UtilswareProductFeature[];
    installLinks: UtilswareProductLink[];
}
