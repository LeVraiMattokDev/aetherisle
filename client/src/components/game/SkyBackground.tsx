/**
 * A layered, animated sky rendered purely with CSS/SVG, sitting behind the
 * (transparent) Pixi canvas so the isle appears to float. Cheap, GPU-composited,
 * and never intercepts pointer events.
 */
const CLOUDS = [
  { top: '12%', size: 260, dur: 90, delay: 0, op: 0.5 },
  { top: '28%', size: 180, dur: 70, delay: -30, op: 0.35 },
  { top: '55%', size: 320, dur: 120, delay: -60, op: 0.28 },
  { top: '70%', size: 200, dur: 100, delay: -15, op: 0.32 },
  { top: '40%', size: 140, dur: 60, delay: -45, op: 0.4 },
];

const STARS = Array.from({ length: 40 }, (_, i) => ({
  left: `${(i * 137.5) % 100}%`,
  top: `${(i * 53.7) % 60}%`,
  dur: 2 + ((i * 7) % 5),
  delay: (i % 10) * 0.4,
  size: 1 + (i % 3),
}));

export function SkyBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Sky gradient */}
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_-20%,#1e2a52_0%,#111a35_45%,#080d1c_100%)]" />

      {/* Aurora glows */}
      <div
        className="absolute -inset-x-20 top-[-10%] h-[60%]"
        style={{
          background: 'radial-gradient(60% 60% at 30% 40%, rgba(94,234,212,0.18), transparent 70%)',
          animation: 'aurora 18s ease-in-out infinite',
        }}
      />
      <div
        className="absolute -inset-x-20 top-[-5%] h-[70%]"
        style={{
          background: 'radial-gradient(50% 50% at 70% 30%, rgba(167,139,250,0.16), transparent 70%)',
          animation: 'aurora 24s ease-in-out infinite reverse',
        }}
      />

      {/* Stars */}
      {STARS.map((s, i) => (
        <span
          key={i}
          className="absolute rounded-full bg-white"
          style={{
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            animation: `twinkle ${s.dur}s ease-in-out ${s.delay}s infinite`,
          }}
        />
      ))}

      {/* Drifting clouds */}
      {CLOUDS.map((c, i) => (
        <div
          key={i}
          className="cloud"
          style={{
            top: c.top,
            width: c.size,
            height: c.size * 0.42,
            opacity: c.op,
            animation: `drift ${c.dur}s linear ${c.delay}s infinite`,
          }}
        />
      ))}
    </div>
  );
}
