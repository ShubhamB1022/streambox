// A Netflix-style video player built on the browser's <video> element.
//
// - MP4 files play natively.
// - HLS streams (.m3u8: the video split into small chunks at several qualities, as
//   Netflix and YouTube do) play through hls.js, which also exposes the quality,
//   subtitle and audio-track lists. Safari can play HLS natively.
// - Menus only appear for options the current video actually has.
//
// Props: src, startAt (seconds to resume from), title, onBack, onProgress(position, duration),
//        onPause(position, duration), onEnded()
import { useCallback, useEffect, useRef, useState } from 'react';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SEEK_STEP = 10; // seconds for ←/→ and the rewind/forward buttons

function formatTime(sec) {
  if (!Number.isFinite(sec)) return '0:00';
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  const m = Math.floor((sec / 60) % 60);
  const h = Math.floor(sec / 3600);
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export default function VideoPlayer({ src, startAt = 0, title, onBack, onProgress, onPause, onEnded }) {
  const videoRef = useRef(null);
  const wrapRef = useRef(null);
  const hlsRef = useRef(null);
  const hideTimer = useRef(null);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0); // bump to retry after an error
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [levels, setLevels] = useState([]); // qualities
  const [level, setLevel] = useState(-1); // -1 = Auto
  const [subs, setSubs] = useState([]);
  const [sub, setSub] = useState(-1); // -1 = Off
  const [audios, setAudios] = useState([]);
  const [audio, setAudio] = useState(0);

  // Keep the latest callbacks in a ref so the video setup below doesn't re-run when
  // the parent re-renders with new function identities.
  const callbacks = useRef({ onProgress, onPause, onEnded });
  callbacks.current = { onProgress, onPause, onEnded };

  // ---- Load the video (re-runs when the source changes or on Retry) ----
  useEffect(() => {
    const video = videoRef.current;
    let cancelled = false;
    setError('');
    setLoading(true);
    setLevels([]); setSubs([]); setAudios([]); setLevel(-1); setSub(-1); setAudio(0);

    const isHls = /\.m3u8($|\?)/i.test(src);

    async function setup() {
      // Prefer hls.js wherever it works (it gives us quality/subtitle/audio lists).
      // Browsers without it (iPhone Safari) play HLS natively instead.
      const Hls = isHls ? (await import('hls.js')).default : null; // downloaded only when needed
      if (cancelled) return;
      if (isHls && !Hls.isSupported() && !video.canPlayType('application/vnd.apple.mpegurl')) {
        return setError('This browser cannot play this video stream.');
      }
      if (isHls && Hls.isSupported()) {
        const hls = new Hls({
          startPosition: startAt > 0 ? startAt : -1,
          // Captions embedded inside the video picture data (CEA-608/708) would show on
          // top of the subtitles chosen in our menu, doubling the text. The menu's
          // subtitle tracks are the one source of subtitles.
          enableCEA708Captions: false,
        });
        hlsRef.current = hls;
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          // A stream can offer one height at several bitrates; show each height once,
          // choosing its best bitrate.
          const best = new Map();
          hls.levels.forEach((l, i) => {
            if (l.height && (!best.has(l.height) || l.bitrate > hls.levels[best.get(l.height)].bitrate)) best.set(l.height, i);
          });
          setLevels([...best].map(([height, index]) => ({ index, height })));
        });
        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
          setSubs(hls.subtitleTracks.map((t, i) => ({ index: i, label: t.name || t.lang || `Subtitles ${i + 1}` })));
          hls.subtitleTrack = -1; // start with subtitles off; the viewer turns them on
          setSub(-1);
        });
        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
          setAudios(hls.audioTracks.map((t, i) => {
            const channels = t.attrs?.CHANNELS;
            const suffix = channels === '2' ? ' (Stereo)' : channels === '6' ? ' (5.1)' : '';
            return { index: i, label: `${t.name || t.lang || `Track ${i + 1}`}${suffix}` };
          }));
          setAudio(hls.audioTrack);
        });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (!data.fatal) return; // hls.js recovers from non-fatal errors by itself
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) return hls.recoverMediaError();
          setError(data.type === Hls.ErrorTypes.NETWORK_ERROR
            ? 'The video could not be loaded. Check your connection and try again.'
            : 'This video could not be played.');
        });
        hls.loadSource(src);
        hls.attachMedia(video);
      } else {
        video.src = src;
        if (startAt > 0) video.addEventListener('loadedmetadata', () => { video.currentTime = startAt; }, { once: true });
        // Subtitles carried natively (e.g. HLS in Safari).
        video.addEventListener('loadedmetadata', () => {
          const tracks = [...video.textTracks].filter((t) => ['subtitles', 'captions'].includes(t.kind));
          tracks.forEach((t) => { t.mode = 'disabled'; });
          setSubs(tracks.map((t, i) => ({ index: i, label: t.label || t.language || `Subtitles ${i + 1}` })));
        }, { once: true });
      }
      // Browsers may block autoplay; the viewer then just presses Play.
      video.play().catch(() => setLoading(false));
    }
    setup();

    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
      hlsRef.current = null;
      video.removeAttribute('src');
      video.load();
    };
    // startAt is read once per source on purpose: changing it mid-play must not reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, reloadKey]);

  // ---- Mirror the <video> element's state into React ----
  useEffect(() => {
    const v = videoRef.current;
    const on = {
      play: () => setPlaying(true),
      pause: () => { setPlaying(false); callbacks.current.onPause?.(v.currentTime, v.duration); },
      timeupdate: () => {
        setCurrent(v.currentTime);
        if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
        callbacks.current.onProgress?.(v.currentTime, v.duration);
      },
      durationchange: () => setDuration(v.duration),
      waiting: () => setLoading(true),
      playing: () => setLoading(false),
      canplay: () => setLoading(false),
      volumechange: () => { setVolume(v.volume); setMuted(v.muted); },
      ratechange: () => setRate(v.playbackRate),
      ended: () => { setPlaying(false); callbacks.current.onEnded?.(); },
      error: () => { if (!hlsRef.current && v.error) setError('This video could not be played.'); },
    };
    Object.entries(on).forEach(([e, fn]) => v.addEventListener(e, fn));
    return () => Object.entries(on).forEach(([e, fn]) => v.removeEventListener(e, fn));
  }, []);

  // ---- Actions ----
  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (v.paused || v.ended) v.play().catch(() => {});
    else v.pause();
  }, []);

  const seekBy = useCallback((delta) => {
    const v = videoRef.current;
    v.currentTime = Math.min(Math.max(v.currentTime + delta, 0), v.duration || 0);
  }, []);

  const changeVolume = useCallback((value) => {
    const v = videoRef.current;
    v.volume = Math.min(Math.max(value, 0), 1);
    v.muted = v.volume === 0;
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.5;
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (wrapRef.current.requestFullscreen) wrapRef.current.requestFullscreen();
    else videoRef.current.webkitEnterFullscreen?.(); // iPhone Safari
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  function chooseLevel(i) {
    if (hlsRef.current) hlsRef.current.currentLevel = i;
    setLevel(i);
  }
  function chooseSub(i) {
    if (hlsRef.current) {
      hlsRef.current.subtitleTrack = i;
      hlsRef.current.subtitleDisplay = i >= 0;
    } else {
      const tracks = [...videoRef.current.textTracks].filter((t) => ['subtitles', 'captions'].includes(t.kind));
      tracks.forEach((t, idx) => { t.mode = idx === i ? 'showing' : 'disabled'; });
    }
    setSub(i);
  }
  function chooseAudio(i) {
    if (hlsRef.current) hlsRef.current.audioTrack = i;
    setAudio(i);
  }

  // ---- Show controls on activity, hide after 3 s of stillness while playing ----
  const poke = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), 3000);
  }, []);
  useEffect(() => () => clearTimeout(hideTimer.current), []);
  const showControls = controlsVisible || !playing || menuOpen || Boolean(error);

  // ---- Keyboard shortcuts ----
  useEffect(() => {
    function onKey(e) {
      if (e.target.closest('input, textarea, select, [contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
      const v = videoRef.current;
      const actions = {
        ' ': togglePlay, k: togglePlay,
        ArrowLeft: () => seekBy(-SEEK_STEP), j: () => seekBy(-SEEK_STEP),
        ArrowRight: () => seekBy(SEEK_STEP), l: () => seekBy(SEEK_STEP),
        ArrowUp: () => changeVolume(v.volume + 0.1),
        ArrowDown: () => changeVolume(v.volume - 0.1),
        m: toggleMute,
        f: toggleFullscreen,
        Escape: () => setMenuOpen(false),
      };
      const action = actions[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!action) return;
      e.preventDefault(); // stop Space/arrows from scrolling the page
      action();
      poke();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, seekBy, changeVolume, toggleMute, toggleFullscreen, poke]);

  const pct = (x) => (duration ? `${(x / duration) * 100}%` : '0%');

  return (
    <div
      ref={wrapRef}
      className={`player ${showControls ? '' : 'hide-cursor'}`}
      onMouseMove={poke}
      onTouchStart={poke}
    >
      <video
        ref={videoRef}
        className="player-video"
        playsInline
        onClick={() => { if (menuOpen) setMenuOpen(false); else togglePlay(); }}
        onDoubleClick={toggleFullscreen}
      />

      {loading && !error && <div className="player-spinner" role="status" aria-label="Loading" />}

      {error && (
        <div className="player-error" role="alert">
          <p>{error}</p>
          <div className="actions">
            <button className="btn btn-light" onClick={() => setReloadKey((k) => k + 1)}>Try again</button>
            {onBack && <button className="btn btn-secondary" onClick={onBack}>Go back</button>}
          </div>
        </div>
      )}

      <div className={`player-ui ${showControls ? 'visible' : ''}`}>
        <div className="player-top">
          {onBack && <button className="player-btn" aria-label="Back" onClick={onBack}>←</button>}
          <span className="player-title">{title}</span>
        </div>

        <div className="player-bottom">
          <div className="timeline" style={{ '--played': pct(current), '--buffered': pct(buffered) }}>
            <input
              type="range"
              aria-label="Seek"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(current, duration || 0)}
              onChange={(e) => { videoRef.current.currentTime = Number(e.target.value); }}
            />
          </div>

          <div className="player-controls">
            <button className="player-btn" aria-label={playing ? 'Pause (K)' : 'Play (K)'} title={playing ? 'Pause (K)' : 'Play (K)'} onClick={togglePlay}>
              {playing ? '❚❚' : '▶'}
            </button>
            <button className="player-btn" aria-label="Rewind 10 seconds" title="Rewind 10s (←)" onClick={() => seekBy(-SEEK_STEP)}>↺10</button>
            <button className="player-btn" aria-label="Forward 10 seconds" title="Forward 10s (→)" onClick={() => seekBy(SEEK_STEP)}>10↻</button>

            <div className="volume">
              <button className="player-btn" aria-label={muted ? 'Unmute (M)' : 'Mute (M)'} title="Mute (M)" onClick={toggleMute}>
                {muted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊'}
              </button>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => changeVolume(Number(e.target.value))}
              />
            </div>

            <span className="player-time">{formatTime(current)} / {formatTime(duration)}</span>
            <span className="spacer" />

            <div className="settings">
              <button className="player-btn" aria-label="Settings" aria-expanded={menuOpen} title="Speed, quality, subtitles" onClick={() => setMenuOpen(!menuOpen)}>⚙</button>
              {menuOpen && (
                <div className="settings-menu" role="menu">
                  <MenuGroup label="Speed" options={SPEEDS.map((s) => ({ value: s, label: s === 1 ? 'Normal' : `${s}×` }))}
                    selected={rate} onSelect={(s) => { videoRef.current.playbackRate = s; }} />
                  {levels.length > 1 && (
                    <MenuGroup label="Quality"
                      options={[{ value: -1, label: 'Auto' }, ...[...levels].sort((a, b) => b.height - a.height).map((l) => ({ value: l.index, label: `${l.height}p` }))]}
                      selected={level} onSelect={chooseLevel} />
                  )}
                  {subs.length > 0 && (
                    <MenuGroup label="Subtitles" options={[{ value: -1, label: 'Off' }, ...subs.map((s) => ({ value: s.index, label: s.label }))]}
                      selected={sub} onSelect={chooseSub} />
                  )}
                  {audios.length > 1 && (
                    <MenuGroup label="Audio" options={audios.map((a) => ({ value: a.index, label: a.label }))}
                      selected={audio} onSelect={chooseAudio} />
                  )}
                </div>
              )}
            </div>

            <button className="player-btn" aria-label={fullscreen ? 'Exit full screen (F)' : 'Full screen (F)'} title="Full screen (F)" onClick={toggleFullscreen}>
              {fullscreen ? '⤡' : '⤢'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MenuGroup({ label, options, selected, onSelect }) {
  return (
    <div className="menu-group">
      <div className="menu-label">{label}</div>
      {options.map((o) => (
        <button key={o.value} role="menuitemradio" aria-checked={o.value === selected}
          className={o.value === selected ? 'active' : ''} onClick={() => onSelect(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
