// An original passport stamp: a perforated edge, a simple drawn motif per design and a
// slight, stable tilt so a page of them feels hand-stamped. No outside art.
const MOTIFS: Record<string, string> = {
  food: "M14 30h24a12 12 0 0 1-24 0Z M20 24c-2-3 2-4 0-7 M26 24c-2-3 2-4 0-7 M32 24c-2-3 2-4 0-7",
  creative: "M17 34c4 0 6-2 6-5l12-12 3 3-12 12c-3 0-5 2-9 2Z M33 15l4-4 4 4-4 4",
  outdoors: "M20 12l-7 12h4l-5 8h16l-5-8h4Z M34 18l-5 9h3l-4 6h12l-4-6h3Z M10 38c6-2 10 2 16 0s10 2 16 0",
  travel: "M14 16h24v14H14Z M14 23h24 M18 30v4 M34 30v4 M12 38h28 M19 19h4v3h-4Z M29 19h4v3h-4Z",
  culture: "M12 18l14-7 14 7Z M15 21v12 M22 21v12 M30 21v12 M37 21v12 M12 35h28",
  home: "M12 24l14-12 14 12 M16 22v14h20V22 M26 31c-4-3-4-6-2-7 1 0 2 1 2 2 0-1 1-2 2-2 2 1 2 4-2 7Z",
  virtual: "M30 12a11 11 0 1 0 8 18 9 9 0 1 1-8-18Z M14 14l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z M38 36l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z",
};
const COLORS: Record<string, string> = {
  food: "#D9774B", creative: "#C0587E", outdoors: "#5E8C61", travel: "#4F7CAC", culture: "#8A6BB0", home: "#B8873B", virtual: "#3F4F8F",
};

function hash(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export function Stamp({ design, seed, size = 72 }: { design: string; seed: string; size?: number }) {
  const tilt = (hash(seed) % 11) - 5;
  const color = COLORS[design] ?? COLORS.home;
  const holes = Array.from({ length: 7 }, (_, i) => 4 + i * 7.33);
  const sides = [5, 13, 21, 29, 37, 45, 53];
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 52 60" style={{ transform: `rotate(${tilt}deg)` }} aria-hidden>
      <rect x="1" y="1" width="50" height="58" rx="2" style={{ fill: "var(--card)" }} />
      {holes.map((x) => <circle key={`t${x}`} cx={x + 0.3} cy="1" r="1.6" style={{ fill: "var(--background)" }} />)}
      {holes.map((x) => <circle key={`b${x}`} cx={x + 0.3} cy="59" r="1.6" style={{ fill: "var(--background)" }} />)}
      {sides.map((y) => <circle key={`l${y}`} cx="1" cy={y} r="1.6" style={{ fill: "var(--background)" }} />)}
      {sides.map((y) => <circle key={`r${y}`} cx="51" cy={y} r="1.6" style={{ fill: "var(--background)" }} />)}
      <rect x="5" y="5" width="42" height="50" rx="1.5" fill={color} opacity="0.14" stroke={color} strokeWidth="1.2" strokeDasharray="2 1.5" />
      <g transform="translate(0 4)" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={MOTIFS[design] ?? MOTIFS.home} />
      </g>
      <circle cx="40" cy="48" r="6" fill="none" stroke={color} strokeWidth="1" opacity="0.55" />
    </svg>
  );
}
