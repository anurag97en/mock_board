import { MEMBERS } from '../lib/questions.js';

// The interview room seen from above: a curved board table, five members, the candidate's chair.
const SEATS = [
  { id: 'm3', x: 120, y: 150 },
  { id: 'm1', x: 230, y: 78 },
  { id: 'chair', x: 360, y: 52 },
  { id: 'm2', x: 490, y: 78 },
  { id: 'm4', x: 600, y: 150 },
];

export default function BoardTable({ speaker = null, listening = false, lang = 'en', compact = false }) {
  return (
    <svg className={'boardsvg' + (compact ? ' compact' : '')} viewBox="0 0 720 330" role="img"
      aria-label={speaker ? `${MEMBERS.find((m) => m.id === speaker)?.en} is speaking` : 'Interview board'}>
      <defs>
        <linearGradient id="tbl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--table-hi)" />
          <stop offset="1" stopColor="var(--table)" />
        </linearGradient>
        <radialGradient id="lamp" cx="0.5" cy="0.35" r="0.6">
          <stop offset="0" stopColor="var(--lamp)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--lamp)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="360" cy="170" rx="340" ry="150" fill="url(#lamp)" />
      {/* table shadow, table, inner edge */}
      <path d="M70 205 Q360 -20 650 205 L590 225 Q360 50 130 225 Z" fill="var(--shadow)" transform="translate(0 12)" />
      <path d="M70 205 Q360 -20 650 205 L590 225 Q360 50 130 225 Z" fill="url(#tbl)" />
      <path d="M130 225 Q360 50 590 225" fill="none" stroke="var(--table-edge)" strokeWidth="3" />
      {/* nameplates + water glasses */}
      {SEATS.map((s, i) => {
        const tx = 360 + (s.x - 360) * 0.78, ty = s.y + 62 + (i === 2 ? 4 : 0);
        return (
          <g key={'np' + s.id}>
            <rect x={tx - 22} y={ty} width="44" height="9" rx="2" fill="var(--plate)" />
            <circle cx={tx + 34} cy={ty + 2} r="5" fill="var(--glass)" stroke="var(--table-edge)" strokeWidth="1" />
          </g>
        );
      })}
      {/* members */}
      {SEATS.map((s) => {
        const m = MEMBERS.find((x) => x.id === s.id);
        const on = speaker === s.id;
        return (
          <g key={s.id} className={'seat' + (on ? ' on' : '')} transform={`translate(${s.x} ${s.y})`}>
            {on && <>
              <circle r="44" className="ring r1" />
              <circle r="44" className="ring r2" />
            </>}
            <ellipse cx="0" cy="34" rx="30" ry="8" fill="var(--shadow)" />
            <circle r="30" fill={on ? 'var(--accent)' : s.id === 'chair' ? 'var(--chair)' : 'var(--member)'} />
            <circle r="30" fill="none" stroke="var(--rim)" strokeWidth="2" />
            <circle cx="-9" cy="-11" r="9" fill="#fff" opacity="0.18" />
            <text y="6" textAnchor="middle" className="seat-initial">{s.id === 'chair' ? (lang === 'hi' ? 'अ' : 'C') : s.id.slice(1)}</text>
            <text y="-42" textAnchor="middle" className="seat-label">{lang === 'hi' ? m.hi : m.en}</text>
          </g>
        );
      })}
      {/* candidate */}
      <g transform="translate(360 288)" className={'cand' + (listening ? ' on' : '')}>
        {listening && <circle r="40" className="ring r1 cand-ring" />}
        <rect x="-34" y="-8" width="68" height="40" rx="12" fill="var(--shadow)" />
        <circle r="26" fill={listening ? 'var(--live)' : 'var(--cand)'} />
        <circle r="26" fill="none" stroke="var(--rim)" strokeWidth="2" />
        <text y="5" textAnchor="middle" className="seat-initial">{lang === 'hi' ? 'आप' : 'You'}</text>
      </g>
    </svg>
  );
}
