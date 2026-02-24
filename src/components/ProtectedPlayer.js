import React, { useEffect, useRef, useCallback, useState } from "react";
import "./ProtectedPlayer.css";

// ─── Config ───
import { PLAYLIST, WATERMARK_TEXT, formatTime } from "./playerConfig";

// ─── Protection Hooks ───
import { useWarningToast, useDisableRightClick, useKeyboardBlock, useDisableDragCopy } from "./useProtection";
import { useDevToolsDetection, useDebuggerTrap } from "./useDevTools";
import { useExtensionBlocker } from "./useExtensionBlocker";
import { useProxyDetection } from "./useProxyDetection";

const ProtectedPlayer = () => {
  const containerRef = useRef(null);
  const watermarkRef = useRef(null);
  const playerRef = useRef(null);
  const intervalRef = useRef(null);
  const controlsTimerRef = useRef(null);

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [devToolsOpen, setDevToolsOpen] = useState(false);
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [proxyDetected, setProxyDetected] = useState(false);

  // ─── Activate protection hooks ───
  const showWarning = useWarningToast();
  useDevToolsDetection(playerRef, setDevToolsOpen);
  useDebuggerTrap();
  useExtensionBlocker();
  useDisableRightClick();
  useDisableDragCopy(showWarning);
  useProxyDetection(useCallback(() => {
    setProxyDetected(true);
    if (playerRef.current && playerRef.current.pauseVideo) {
      playerRef.current.pauseVideo();
    }
  }, []));

  // ─── Auto-hide controls ───
  const resetControlsTimer = useCallback(() => {
    setShowControls(true);
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = setTimeout(() => {
      if (playerRef.current && playerRef.current.getPlayerState && playerRef.current.getPlayerState() === 1) {
        setShowControls(false);
      }
    }, 3000);
  }, []);

  // ─── Play / Pause ───
  const togglePlay = useCallback(() => {
    const player = playerRef.current;
    if (!player || !player.getPlayerState) return;
    const state = player.getPlayerState();
    if (state === 1) {
      player.pauseVideo();
    } else {
      player.playVideo();
    }
  }, []);

  // Activate keyboard blocking (needs togglePlay)
  useKeyboardBlock(showWarning, togglePlay, playerRef);

  // ─── Skip Forward / Backward ───
  const skipForward = useCallback(() => {
    const player = playerRef.current;
    if (!player || !player.getCurrentTime) return;
    player.seekTo(player.getCurrentTime() + 10, true);
  }, []);

  const skipBackward = useCallback(() => {
    const player = playerRef.current;
    if (!player || !player.getCurrentTime) return;
    player.seekTo(Math.max(0, player.getCurrentTime() - 10), true);
  }, []);

  // ─── Play specific video from playlist ───
  const playVideoAt = useCallback((index) => {
    const player = playerRef.current;
    if (!player || !player.loadVideoById || index < 0 || index >= PLAYLIST.length) return;
    setCurrentVideoIndex(index);
    player.loadVideoById(PLAYLIST[index].id);
    setCurrentTime(0);
    setBuffered(0);
  }, []);

  const playNext = useCallback(() => {
    const nextIndex = (currentVideoIndex + 1) % PLAYLIST.length;
    playVideoAt(nextIndex);
  }, [currentVideoIndex, playVideoAt]);

  const playPrev = useCallback(() => {
    const prevIndex = (currentVideoIndex - 1 + PLAYLIST.length) % PLAYLIST.length;
    playVideoAt(prevIndex);
  }, [currentVideoIndex, playVideoAt]);

  // ─── Seek handler ───
  const handleSeek = useCallback(
    (e) => {
      const player = playerRef.current;
      if (!player || !duration) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const newTime = pos * duration;
      player.seekTo(newTime, true);
      setCurrentTime(newTime);
    },
    [duration]
  );

  // ─── Volume handler ───
  const handleVolumeChange = useCallback((e) => {
    const player = playerRef.current;
    if (!player) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    player.setVolume(pos);
    setVolume(pos);
    if (pos === 0) {
      player.mute();
      setIsMuted(true);
    } else if (player.isMuted()) {
      player.unMute();
      setIsMuted(false);
    }
  }, []);

  // ─── Mute toggle ───
  const toggleMute = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    if (player.isMuted()) {
      player.unMute();
      setIsMuted(false);
    } else {
      player.mute();
      setIsMuted(true);
    }
  }, []);

  // ─── Fullscreen toggle ───
  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!document.fullscreenElement) {
      container.requestFullscreen().catch(() => { });
    } else {
      document.exitFullscreen().catch(() => { });
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // ─── Load YouTube IFrame API ───
  useEffect(() => {
    if (window.YT && window.YT.Player) {
      createPlayer();
      return;
    }

    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    const firstScript = document.getElementsByTagName("script")[0];
    firstScript.parentNode.insertBefore(tag, firstScript);

    window.onYouTubeIframeAPIReady = () => {
      createPlayer();
    };

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createPlayer = () => {
    playerRef.current = new window.YT.Player("yt-player-target", {
      videoId: PLAYLIST[0].id,
      playerVars: {
        controls: 0,
        modestbranding: 1,
        rel: 0,
        iv_load_policy: 3,
        showinfo: 0,
        fs: 0,
        disablekb: 1,
        playsinline: 1,
        origin: window.location.origin,
      },
      events: {
        onReady: onPlayerReady,
        onStateChange: onPlayerStateChange,
      },
    });
  };

  const onPlayerReady = (event) => {
    setIsReady(true);
    setDuration(event.target.getDuration());
    setVolume(event.target.getVolume());
    setIsMuted(event.target.isMuted());

    intervalRef.current = setInterval(() => {
      if (playerRef.current && playerRef.current.getCurrentTime) {
        setCurrentTime(playerRef.current.getCurrentTime());
        setDuration(playerRef.current.getDuration());
        setBuffered(playerRef.current.getVideoLoadedFraction() * playerRef.current.getDuration());
      }
    }, 250);
  };

  const onPlayerStateChange = (event) => {
    if (event.data === 1) {
      setIsPlaying(true);
      resetControlsTimer();
    } else if (event.data === 2) {
      setIsPlaying(false);
      setShowControls(true);
    } else if (event.data === 0) {
      setIsPlaying(false);
      setShowControls(true);
      const nextIndex = (currentVideoIndex + 1) % PLAYLIST.length;
      setCurrentVideoIndex(nextIndex);
      if (playerRef.current && playerRef.current.loadVideoById) {
        playerRef.current.loadVideoById(PLAYLIST[nextIndex].id);
      }
    }
  };

  // ─── Moving watermark animation ───
  useEffect(() => {
    let animationId;
    let posX = 10;
    let posY = 20;
    let dirX = 1;
    let dirY = 0.5;
    const speed = 0.8;

    const animate = () => {
      if (!watermarkRef.current || !containerRef.current) {
        animationId = requestAnimationFrame(animate);
        return;
      }

      const container = containerRef.current.getBoundingClientRect();
      const wm = watermarkRef.current;
      const wmRect = wm.getBoundingClientRect();

      posX += dirX * speed;
      posY += dirY * speed;

      if (posX + wmRect.width >= container.width || posX <= 0) {
        dirX *= -1;
        posX = Math.max(0, Math.min(posX, container.width - wmRect.width));
      }
      if (posY + wmRect.height >= container.height || posY <= 0) {
        dirY *= -1;
        posY = Math.max(0, Math.min(posY, container.height - wmRect.height));
      }

      wm.style.left = `${posX}px`;
      wm.style.top = `${posY}px`;

      animationId = requestAnimationFrame(animate);
    };

    animationId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationId);
  }, []);

  const seekPercent = duration ? (currentTime / duration) * 100 : 0;
  const bufferedPercent = duration ? (buffered / duration) * 100 : 0;

  return (
    <div className="player-page" onContextMenu={(e) => e.preventDefault()}>
      {/* Ambient background blobs */}
      <div className="ambient-bg">
        <div className="ambient-blob blob-1" />
        <div className="ambient-blob blob-2" />
        <div className="ambient-blob blob-3" />
      </div>

      {/* Header */}
      <header className="player-header">
        <div className="header-brand">
          <div className="brand-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
          </div>
          <span className="brand-text">SecurePlay</span>
        </div>
        <div className="header-actions">
          <div className="header-badge">
            <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
              <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" />
            </svg>
            Protected
          </div>
          <div className="header-status">
            <span className="status-dot" />
            Live Session
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="player-main">
        {/* Player Container */}
        <div className="player-wrapper">
          <div
            className={`player-container${(devToolsOpen || proxyDetected) ? " blurred" : ""}`}
            ref={containerRef}
            onContextMenu={(e) => e.preventDefault()}
            onMouseMove={resetControlsTimer}
            onMouseLeave={() => {
              if (isPlaying) setShowControls(false);
            }}
          >
            <div id="yt-player-target" className="yt-player-iframe" />

            <div
              className="click-overlay"
              onClick={togglePlay}
              onDoubleClick={toggleFullscreen}
            />

            {isReady && !isPlaying && (
              <div className="big-play-btn" onClick={togglePlay}>
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </div>
            )}

            {/* Custom Controls Bar */}
            <div className={`controls-bar ${showControls ? "visible" : "hidden"}`}>
              <div className="seek-bar-container" onClick={handleSeek}>
                <div className="seek-bar-track">
                  <div className="seek-bar-buffered" style={{ width: `${bufferedPercent}%` }} />
                  <div className="seek-bar-progress" style={{ width: `${seekPercent}%` }} />
                  <div className="seek-bar-thumb" style={{ left: `${seekPercent}%` }} />
                </div>
              </div>

              <div className="controls-row">
                <div className="controls-left">
                  <button className="ctrl-btn" onClick={skipBackward} title="Rewind 10s">
                    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z" /><text x="12" y="15.5" textAnchor="middle" fontSize="7.5" fontWeight="bold" fill="currentColor">10</text></svg>
                  </button>

                  <button className="ctrl-btn play-btn" onClick={togglePlay} title={isPlaying ? "Pause" : "Play"}>
                    {isPlaying ? (
                      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zm8 0h4v16h-4z" /></svg>
                    ) : (
                      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                    )}
                  </button>

                  <button className="ctrl-btn" onClick={skipForward} title="Forward 10s">
                    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 13c0 3.31-2.69 6-6 6s-6-2.69-6-6 2.69-6 6-6v4l5-5-5-5v4c-4.42 0-8 3.58-8 8s3.58 8 8 8 8-3.58 8-8h-2z" /><text x="12" y="15.5" textAnchor="middle" fontSize="7.5" fontWeight="bold" fill="currentColor">10</text></svg>
                  </button>

                  <div className="volume-group">
                    <button className="ctrl-btn" onClick={toggleMute} title={isMuted ? "Unmute" : "Mute"}>
                      {isMuted || volume === 0 ? (
                        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0021 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 003.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" /></svg>
                      ) : volume < 50 ? (
                        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z" /></svg>
                      ) : (
                        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" /></svg>
                      )}
                    </button>

                    <div className="volume-slider-container" onClick={handleVolumeChange}>
                      <div className="volume-track">
                        <div className="volume-fill" style={{ width: `${isMuted ? 0 : volume}%` }} />
                      </div>
                    </div>
                  </div>

                  <span className="time-display">
                    <span className="time-current">{formatTime(currentTime)}</span>
                    <span className="time-separator">/</span>
                    <span className="time-duration">{formatTime(duration)}</span>
                  </span>
                </div>

                <div className="controls-right">
                  <button className="ctrl-btn" onClick={playPrev} title="Previous Video">
                    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" /></svg>
                  </button>

                  <button className="ctrl-btn" onClick={playNext} title="Next Video">
                    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" /></svg>
                  </button>

                  <button className={`ctrl-btn${showPlaylist ? " active" : ""}`} onClick={() => setShowPlaylist((p) => !p)} title="Playlist">
                    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z" /></svg>
                  </button>

                  <button className="ctrl-btn" onClick={toggleFullscreen} title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}>
                    {isFullscreen ? (
                      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" /></svg>
                    ) : (
                      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" /></svg>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="watermark" ref={watermarkRef}>
              {WATERMARK_TEXT}
            </div>

            <div className="anti-capture-layer" />
          </div>

          {/* Now Playing Bar */}
          <div className="now-playing-bar">
            <div className="now-playing-info">
              <div className="now-playing-dot" />
              <span className="now-playing-label">Now Playing</span>
              <span className="now-playing-title">{PLAYLIST[currentVideoIndex]?.title}</span>
            </div>
            <span className="now-playing-count">{currentVideoIndex + 1} / {PLAYLIST.length}</span>
          </div>
        </div>

        {/* Playlist Panel */}
        <div className={`playlist-panel${showPlaylist ? " open" : ""}`}>
          <div className="playlist-header">
            <div className="playlist-header-left">
              <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z" /></svg>
              <h3>Playlist</h3>
              <span className="playlist-count">{PLAYLIST.length}</span>
            </div>
            <button className="playlist-close" onClick={() => setShowPlaylist(false)}>
              <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          </div>
          <div className="playlist-items">
            {PLAYLIST.map((video, index) => (
              <div
                key={video.id}
                className={`playlist-item${index === currentVideoIndex ? " active" : ""}`}
                onClick={() => playVideoAt(index)}
              >
                <span className="playlist-index">{String(index + 1).padStart(2, '0')}</span>
                <div className="playlist-item-info">
                  <span className="playlist-title">{video.title}</span>
                  {index === currentVideoIndex && (
                    <span className="playlist-playing">
                      <span className="playing-bars">
                        <span /><span /><span />
                      </span>
                      Now Playing
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Warning Notice */}
      <div className="legal-notice">
        <div className="notice-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        </div>
        <div className="notice-content">
          <h3>Content Protection Active</h3>
          <p>
            This video is protected content. Any attempt to download, record,
            screenshot, screen-capture, or redistribute this video is{" "}
            <strong>strictly prohibited</strong>. All viewing sessions are monitored.
          </p>
        </div>
      </div>

      {/* Footer */}
      <footer className="player-footer">
        <div className="footer-inner">
          <span className="footer-brand">SecurePlay</span>
          <span className="footer-divider">·</span>
          <span>© 2026 All rights reserved</span>
        </div>
      </footer>
    </div>
  );
};

export default ProtectedPlayer;
