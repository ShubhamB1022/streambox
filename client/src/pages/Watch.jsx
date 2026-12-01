import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import VideoPlayer from '../components/VideoPlayer.jsx';
import NotFound from './NotFound.jsx';

const SAVE_EVERY = 10; // seconds of playback between automatic saves

export default function Watch() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [title, setTitle] = useState(null);
  const [play, setPlay] = useState(null); // { videoUrl, startAt }
  const [error, setError] = useState(null);

  // Progress bookkeeping lives in refs: it changes every second and must not re-render.
  const last = useRef({ position: 0, duration: 0 }); // latest known position
  const lastSaved = useRef(0);
  const armed = useRef(false); // false until the resume position has been reached

  useEffect(() => {
    setTitle(null); setPlay(null); setError(null);
    Promise.all([api(`/titles/${id}`), api(`/titles/${id}/play`)])
      .then(([t, p]) => {
        setTitle(t);
        setPlay(p);
        lastSaved.current = p.startAt;
        // Until playback reaches the saved spot, ignore position reports: the first
        // reports can say 0:00 and would otherwise overwrite the saved progress.
        armed.current = p.startAt <= 0;
      })
      .catch((e) => setError(e));
  }, [id]);

  const save = useCallback((position, duration, { keepalive = false } = {}) => {
    if (!armed.current || !Number.isFinite(duration) || duration <= 0 || position < 1) return;
    lastSaved.current = position;
    api(`/progress/${id}`, { method: 'PUT', body: { position, duration }, keepalive }).catch(() => {
      // A failed save is not worth interrupting the movie for; the next save retries.
    });
  }, [id]);

  const onProgress = useCallback((position, duration) => {
    if (!armed.current) {
      if (position < (play?.startAt ?? 0) - 2) return;
      armed.current = true;
    }
    last.current = { position, duration };
    if (Math.abs(position - lastSaved.current) >= SAVE_EVERY) save(position, duration);
  }, [play, save]);

  const onPause = useCallback((position, duration) => save(position, duration), [save]);

  // Save one last time when leaving the page or closing the tab.
  useEffect(() => {
    const flush = () => save(last.current.position, last.current.duration, { keepalive: true });
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, [save]);

  const goBack = () => navigate(`/title/${id}`);

  if (error?.status === 404) return <NotFound message="That title isn't available." />;
  if (error) {
    return (
      <div className="status">
        <p className="error">{error.message}</p>
        <button className="btn btn-primary" onClick={() => navigate(0)}>Try again</button>
      </div>
    );
  }
  if (!title || !play) return <div className="watch-page"><div className="player-spinner" role="status" aria-label="Loading" /></div>;

  return (
    <div className="watch-page">
      <VideoPlayer
        src={play.videoUrl}
        startAt={play.startAt}
        title={title.title}
        onBack={goBack}
        onProgress={onProgress}
        onPause={onPause}
        onEnded={() => { save(last.current.duration, last.current.duration); goBack(); }}
      />
    </div>
  );
}
