import { useEffect, useRef } from 'react';
import VideoPlayer from './VideoPlayer.jsx';

// Plays a trailer in a pop-up over the page. Closes with ✕, Escape or a click outside.
export default function TrailerModal({ src, title, onClose }) {
  const closeBtn = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  // Runs once while open (not on every re-render of the parent).
  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape' && !document.fullscreenElement) close.current(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden'; // stop the page behind from scrolling
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, []);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={`${title} trailer`} onClick={(e) => e.stopPropagation()}>
        <button ref={closeBtn} className="modal-close" aria-label="Close trailer" onClick={onClose}>✕</button>
        <VideoPlayer src={src} title={`${title}: Trailer`} />
      </div>
    </div>
  );
}
