/**
 * Line drawing for the sign-in page: a pencil sketches a newspaper proof, a comment is pinned, then it's approved.
 * Decorative. Plays once in under 5 seconds (styles.css, "Sign-in page"); with reduced motion it's simply finished.
 */
const line = (d: string, at: number, dur: number, cls = "") => <path key={d} d={d} pathLength={1} className={`draw ${cls}`} style={{ animationDelay: `${at}s`, animationDuration: `${dur}s` }} />;

export function LoginDoodle({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 320" fill="none" stroke="var(--color-navy)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M62 43c52-4 98-5 146-3l37 36c2 66 1 134-2 203-60 4-121 4-181 1-3-79-3-158 0-237Z" fill="#fff" fillOpacity={0.75} stroke="none" className="pop" style={{ animationDelay: "0.5s" }} />
      {line("M62 43c52-4 98-5 146-3l37 36c2 66 1 134-2 203-60 4-121 4-181 1-3-79-3-158 0-237Z", 0.1, 0.9)}
      {line("M208 40c-1 13-1 25 1 37 12 1 24 1 36-1", 0.9, 0.25)}
      {/* Masthead and rule */}
      {line("M82 74c6-13 12-13 13 0 5-12 12-13 13 0 6-13 12-12 14 0 6-12 13-13 14 0 6-12 12-11 14 0 8-9 14-9 26-3", 1.1, 0.5)}
      {line("M80 93c48-3 96-3 146-1", 1.5, 0.25)}
      {/* Photo: hills and a sun */}
      {line("M81 109c24-2 48-2 72 0 2 23 2 46 0 68-24 2-48 2-72 0-2-23-2-45 0-68Z", 1.7, 0.4)}
      {line("M83 165c9-14 17-25 24-25 8 0 12 17 18 17 6 0 9-11 14-11 5 0 9 8 13 17", 2, 0.3, "blue")}
      {line("M134 121c7-1 11 9 4 13-8 3-14-8-4-13Z", 2.2, 0.2, "coral")}
      {/* Columns of text */}
      {["M170 112c19-2 36-1 55 0", "M170 129c18 1 36-1 54 0", "M170 146c19-1 35 1 55 0", "M170 163c12-1 24 0 38 0", "M82 200c46-2 94-1 142 0", "M82 218c47 1 94-1 141 0", "M82 236c34-1 62 0 92 0", "M82 254c26 1 48 0 70 0"].map((d, i) => line(d, 2.3 + i * 0.09, 0.2, "soft"))}
      {/* Pinned comment */}
      <g className="pop" style={{ animationDelay: "3.2s" }}>
        <path d="M225 104c30-4 58-3 74 0 4 15 4 31 0 46-15 3-31 3-46 2-6 8-13 13-21 16 3-6 4-11 3-17-4 0-7 0-10-1-4-15-4-31 0-46Z" fill="var(--color-coral)" />
        <path d="M241 120c14-1 28-1 43 0M241 135c9-1 17 0 26 0" stroke="#fff" />
      </g>
      {/* Approved */}
      <circle cx="222" cy="264" r="35" fill="var(--color-blue)" stroke="none" className="pop" style={{ animationDelay: "3.7s" }} />
      {line("M206 265c5 4 9 9 12 14 7-14 14-24 23-32", 4, 0.35, "white")}
      <g className="pencil">
        <path d="M0 0l5-17 40-40 12 12-40 40Z" fill="var(--color-gold)" />
        <path d="M5-17l12 12M37-49l12 12" />
      </g>
    </svg>
  );
}
