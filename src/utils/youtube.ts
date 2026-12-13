import { isAppBuild, isExtnBuild } from '@/constants/build-info';
import { JAWebRootUrl } from '@/constants/urls';

export const youtubeVideoIdPattern = /^[\w-]{11}$/;

export const getYoutubeThumbnailUrl = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

/** Extension and desktop pages can only frame the web app, so the player is embedded through its relay page there. */
export function getYoutubeEmbedUrl(videoId: string): string {
    if (isExtnBuild || isAppBuild) {
        return `${JAWebRootUrl}/video-player.html?${new URLSearchParams({ v: videoId }).toString()}`;
    }
    return `https://www.youtube.com/embed/${videoId}?${new URLSearchParams({ rel: '0', autoplay: '1', cc_load_policy: '1' }).toString()}`;
}
