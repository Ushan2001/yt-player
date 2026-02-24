import { useEffect } from "react";

/**
 * Detects DevTools open state using window size heuristic.
 * Pauses the video when DevTools is detected.
 */
export const useDevToolsDetection = (playerRef, setDevToolsOpen) => {
    useEffect(() => {
        const threshold = 160;
        const checkDevTools = () => {
            const widthDiff = window.outerWidth - window.innerWidth > threshold;
            const heightDiff = window.outerHeight - window.innerHeight > threshold;
            const isOpen = widthDiff || heightDiff;

            setDevToolsOpen((prev) => {
                if (isOpen && !prev) {
                    if (playerRef.current && playerRef.current.pauseVideo) {
                        playerRef.current.pauseVideo();
                    }
                }
                return isOpen;
            });
        };

        const intervalId = setInterval(checkDevTools, 500);
        window.addEventListener("resize", checkDevTools);

        return () => {
            clearInterval(intervalId);
            window.removeEventListener("resize", checkDevTools);
        };
    }, [playerRef, setDevToolsOpen]);
};

/**
 * Debugger trap — fires debugger statement every 100ms to make
 * the Sources tab in DevTools annoying to use.
 */
export const useDebuggerTrap = () => {
    useEffect(() => {
        const trapId = setInterval(() => {
            // eslint-disable-next-line no-debugger
            (function () { debugger; })();
        }, 100);
        return () => clearInterval(trapId);
    }, []);
};
