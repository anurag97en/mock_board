import { useEffect, useRef, useState } from 'react';

// Mounts the Three.js board room; falls back to the flat board picture if WebGL is unavailable.
export default function Stage3D({ room, phase, speaker, candidateSex = 'm', lang = 'en', micLevel, onFail, preview = false }) {
  const host = useRef(null);
  const scene = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true, s = null;
    import('../three/BoardRoom3D.js').then(({ BoardRoom3D }) => {
      if (!alive || !host.current) return;
      try {
        s = new BoardRoom3D(host.current, room, { candidate: { sex: candidateSex }, lang });
        scene.current = s;
        s.setState({ phase: preview ? 'idle' : phase, speaker });
        if (micLevel) s.setMicLevelGetter(micLevel);
      } catch (e) { setFailed(true); onFail?.(e); }
    }).catch((e) => { setFailed(true); onFail?.(e); });
    return () => { alive = false; s?.dispose(); scene.current = null; };
  }, [room.id, candidateSex]);

  useEffect(() => { scene.current?.setState({ phase: preview ? 'idle' : phase, speaker }); }, [phase, speaker, preview]);
  useEffect(() => { if (micLevel) scene.current?.setMicLevelGetter(micLevel); }, [micLevel]);

  // In previews, slowly cycle through members so the room feels alive.
  useEffect(() => {
    if (!preview) return;
    let i = 0;
    const ids = room.members.map((m) => m.id);
    const t = setInterval(() => {
      const s = scene.current; if (!s) return;
      i = (i + 1) % (ids.length + 1);
      if (i === ids.length) s.setState({ phase: 'answering' });
      else s.setState({ phase: 'speaking', speaker: ids[i] });
    }, 2600);
    return () => clearInterval(t);
  }, [preview, room.id]);

  return <div ref={host} className={'stage3d' + (failed ? ' failed' : '')}>{failed && <p className="nogl">3D view isn’t supported on this device — the interview works the same without it.</p>}</div>;
}
