import { useEffect, useCallback } from "react";

/**
 * Shows a warning toast notification for blocked actions.
 */
export const useWarningToast = () => {
    const showWarning = useCallback(() => {
        const existing = document.querySelector(".illegal-warning-toast");
        if (existing) existing.remove();

        const toast = document.createElement("div");
        toast.className = "illegal-warning-toast";
        toast.innerHTML = `
      <div class="toast-icon">⚠️</div>
      <div class="toast-text">
        <strong>Action Blocked</strong>
        <p>Downloading, copying, or screenshotting this video is illegal and prohibited.</p>
      </div>
    `;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.classList.add("fade-out");
            setTimeout(() => toast.remove(), 500);
        }, 3000);
    }, []);

    return showWarning;
};

/**
 * Disables right-click context menu everywhere.
 */
export const useDisableRightClick = () => {
    useEffect(() => {
        const handleContextMenu = (e) => {
            e.preventDefault();
            e.stopPropagation();
            return false;
        };
        document.addEventListener("contextmenu", handleContextMenu, true);
        return () =>
            document.removeEventListener("contextmenu", handleContextMenu, true);
    }, []);
};

/**
 * Blocks common keyboard shortcuts (PrintScreen, Ctrl+S, Ctrl+U, F12, etc.)
 * Also handles Space (play/pause) and Arrow keys (seek).
 */
export const useKeyboardBlock = (showWarning, togglePlay, playerRef) => {
    useEffect(() => {
        const handleKeyDown = (e) => {
            // Space bar → toggle play/pause
            if (e.code === "Space") {
                e.preventDefault();
                togglePlay();
                return false;
            }

            // Block Tab key
            if (e.key === "Tab") {
                e.preventDefault();
                e.stopPropagation();
                return false;
            }

            // Left/Right arrow → seek ±5s
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                const player = playerRef.current;
                if (player && player.getCurrentTime) {
                    const offset = e.key === "ArrowRight" ? 5 : -5;
                    player.seekTo(player.getCurrentTime() + offset, true);
                }
                return false;
            }

            // PrintScreen
            if (e.key === "PrintScreen") {
                e.preventDefault();
                navigator.clipboard.writeText("").catch(() => { });
                showWarning();
                return false;
            }

            // Win + G (Xbox Game Bar)
            if (e.metaKey && e.key.toLowerCase() === "g") {
                e.preventDefault();
                e.stopPropagation();
                showWarning();
                return false;
            }

            // Win + Shift + S (Snipping Tool)
            if (e.metaKey && e.shiftKey && e.key.toLowerCase() === "s") {
                e.preventDefault();
                e.stopPropagation();
                navigator.clipboard.writeText("").catch(() => { });
                showWarning();
                return false;
            }

            // Ctrl+C / Ctrl+V
            if (e.ctrlKey && ["c", "v"].includes(e.key.toLowerCase()) && !e.shiftKey) {
                e.preventDefault();
                e.stopPropagation();
                showWarning();
                return false;
            }

            // Ctrl+S / Ctrl+U / Ctrl+P / Ctrl+Shift+I / Ctrl+Shift+J / Ctrl+Shift+C / F12
            if (
                (e.ctrlKey && ["s", "u", "p"].includes(e.key.toLowerCase())) ||
                (e.ctrlKey &&
                    e.shiftKey &&
                    ["i", "j", "c", "s"].includes(e.key.toLowerCase())) ||
                e.key === "F12"
            ) {
                e.preventDefault();
                e.stopPropagation();
                showWarning();
                return false;
            }
        };

        document.addEventListener("keydown", handleKeyDown, true);
        const handleKeyUp = (e) => {
            if (e.key === "PrintScreen") {
                navigator.clipboard.writeText("").catch(() => { });
            }
        };
        document.addEventListener("keyup", handleKeyUp);
        return () => {
            document.removeEventListener("keydown", handleKeyDown, true);
            document.removeEventListener("keyup", handleKeyUp);
        };
    }, [showWarning, togglePlay, playerRef]);
};

/**
 * Disables drag, copy, and text selection.
 */
export const useDisableDragCopy = (showWarning) => {
    useEffect(() => {
        const preventDrag = (e) => e.preventDefault();
        const preventCopy = (e) => {
            e.preventDefault();
            showWarning();
        };
        const preventSelect = (e) => e.preventDefault();

        document.addEventListener("dragstart", preventDrag, true);
        document.addEventListener("copy", preventCopy, true);
        document.addEventListener("selectstart", preventSelect, true);

        return () => {
            document.removeEventListener("dragstart", preventDrag, true);
            document.removeEventListener("copy", preventCopy, true);
            document.removeEventListener("selectstart", preventSelect, true);
        };
    }, [showWarning]);
};
