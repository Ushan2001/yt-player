// ─── Playlist Configuration ───
const parsePlaylist = () => {
    const raw = process.env.REACT_APP_PLAYLIST || "";
    if (!raw) return [{ id: "XXO-y5LWLn4", title: "Default Video" }];
    return raw.split(",").map((entry) => {
        const [id, ...titleParts] = entry.split(":");
        return { id: id.trim(), title: titleParts.join(":").trim() || "Untitled" };
    });
};

export const PLAYLIST = parsePlaylist();

export const WATERMARK_TEXT = process.env.REACT_APP_WATERMARK_TEXT || "PROTECTED";

export const formatTime = (seconds) => {
    if (isNaN(seconds) || !isFinite(seconds)) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
};
