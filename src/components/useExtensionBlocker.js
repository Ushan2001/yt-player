import { useEffect } from "react";

// Common selectors/IDs/classes injected by download extensions
const EXTENSION_SELECTORS = [
    '#IDMLinks', '#idm-download-panel', '.idm_dwnl_area',           // IDM
    '#sfHelper', '.sf-helper', '.savefrom-helper', '[class*="savefrom"]', // SaveFrom
    '#downloadHelper', '.download-helper', '.video-download-helper', // Video DownloadHelper
    '.fvd-popup', '#fvd_single_button', '[class*="fvd"]',           // FVD Downloader
    '.ytdl-btn', '.ytdl-menu', '[class*="ytdl"]',                   // YouTube Downloader
    '[class*="download-button"]', '[class*="downloadBtn"]',
    '[id*="download-ext"]', '[class*="ext-download"]',
    '#yt-downloader', '.yt-downloader',
];

/**
 * Blocks download extensions (IDM, SaveFrom, Video DownloadHelper, etc.)
 * Uses MutationObserver, periodic cleanup, and blob URL override.
 */
export const useExtensionBlocker = () => {
    useEffect(() => {
        // MutationObserver — detect and remove injected extension elements
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeType !== 1) return;
                    const el = node;

                    for (const selector of EXTENSION_SELECTORS) {
                        try {
                            if (el.matches && el.matches(selector)) {
                                el.remove();
                                return;
                            }
                            const children = el.querySelectorAll(selector);
                            children.forEach((child) => child.remove());
                        } catch (e) { /* ignore */ }
                    }

                    // Remove injected <a> tags with download attributes
                    if (el.tagName === 'A' && el.hasAttribute('download')) {
                        el.remove();
                    }
                });
            });
        });

        observer.observe(document.body, { childList: true, subtree: true });

        // Periodic cleanup scan
        const cleanupId = setInterval(() => {
            EXTENSION_SELECTORS.forEach((selector) => {
                try {
                    document.querySelectorAll(selector).forEach((el) => el.remove());
                } catch (e) { /* ignore */ }
            });
        }, 2000);

        // Override URL.createObjectURL to block blob-based video downloads
        const originalCreateObjectURL = URL.createObjectURL;
        URL.createObjectURL = function (obj) {
            if (obj instanceof Blob && (obj.type.startsWith('video/') || obj.type.startsWith('audio/'))) {
                console.warn('[SecurePlayer] Blob download blocked.');
                return '';
            }
            return originalCreateObjectURL.call(this, obj);
        };

        return () => {
            observer.disconnect();
            clearInterval(cleanupId);
            URL.createObjectURL = originalCreateObjectURL;
        };
    }, []);
};
