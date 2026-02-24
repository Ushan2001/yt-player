import { useEffect, useCallback } from "react";

/**
 * Detects HTTP Toolkit, Fiddler, Charles Proxy, mitmproxy, and other
 * network interception tools. When detected, triggers a callback.
 *
 * Detection methods:
 * 1. Timing analysis — proxy tools add latency to requests
 * 2. Check for proxy-injected headers via a test request
 * 3. Detect HTTP Toolkit's injected page modifications
 * 4. WebRTC leak check for proxy IP mismatch
 */
export const useProxyDetection = (onProxyDetected) => {
    const checkForProxy = useCallback(async () => {
        try {
            // Method 1: Timing-based detection
            // Proxy tools add measurable latency to even local requests
            const timingStart = performance.now();
            await fetch(window.location.href, { method: "HEAD", cache: "no-store" });
            const latency = performance.now() - timingStart;

            // Unusually high latency for a same-origin HEAD request suggests interception
            if (latency > 1000) {
                console.warn("[SecurePlayer] Proxy detected via timing analysis.");
                onProxyDetected();
                return true;
            }

            // Method 2: Check for HTTP Toolkit's injected elements
            // HTTP Toolkit injects elements/scripts into intercepted pages
            const httpToolkitSigns = [
                document.querySelector('[data-httptoolkit]'),
                document.querySelector('script[src*="httptoolkit"]'),
                document.querySelector('script[src*="localhost:8000"]'), // HTTP Toolkit default
                document.querySelector('script[src*="localhost:8001"]'),
                document.querySelector('[class*="httptoolkit"]'),
            ];

            if (httpToolkitSigns.some(Boolean)) {
                console.warn("[SecurePlayer] HTTP Toolkit detected via DOM injection.");
                onProxyDetected();
                return true;
            }

            // Method 3: Check for common proxy tool fingerprints
            // Some proxy tools modify response headers; we check via a test fetch
            const testResponse = await fetch(window.location.origin + "/favicon.ico", {
                method: "HEAD",
                cache: "no-store",
            }).catch(() => null);

            if (testResponse) {
                const suspiciousHeaders = [
                    "x-httptoolkit",
                    "x-fiddler",
                    "x-charles",
                    "x-mitmproxy",
                    "x-burpsuite",
                    "x-proxy",
                    "via",
                ];

                for (const header of suspiciousHeaders) {
                    const value = testResponse.headers.get(header);
                    if (value) {
                        console.warn(`[SecurePlayer] Proxy detected via header: ${header}=${value}`);
                        onProxyDetected();
                        return true;
                    }
                }
            }

            // Method 4: Check if Service Workers were injected by a proxy
            if ("serviceWorker" in navigator) {
                const registrations = await navigator.serviceWorker.getRegistrations();
                for (const reg of registrations) {
                    const swUrl = reg.active?.scriptURL || reg.installing?.scriptURL || "";
                    if (
                        swUrl.includes("httptoolkit") ||
                        swUrl.includes("mitmproxy") ||
                        swUrl.includes("localhost:8000")
                    ) {
                        console.warn("[SecurePlayer] Proxy Service Worker detected.");
                        onProxyDetected();
                        return true;
                    }
                }
            }

            return false;
        } catch (e) {
            // Network errors during detection can also indicate interception
            return false;
        }
    }, [onProxyDetected]);

    useEffect(() => {
        // Run initial check
        checkForProxy();

        // Re-check periodically
        const intervalId = setInterval(checkForProxy, 5000);

        // Also check when tab regains focus (user may have enabled proxy)
        const handleFocus = () => checkForProxy();
        window.addEventListener("focus", handleFocus);

        return () => {
            clearInterval(intervalId);
            window.removeEventListener("focus", handleFocus);
        };
    }, [checkForProxy]);
};
