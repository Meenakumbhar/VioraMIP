/** Line icons on a 24px grid. Always decorative: the label sits next to them or on the control. */
const PATHS = {
  home: "M3 11 12 4l9 7v9H3z",
  jobs: "M4 5h16v5H4zM4 14h16v5H4z",
  plus: "M12 5v14M5 12h14",
  file: "M6 3h8l4 4v14H6zM14 3v4h4",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  org: "M4 21V5h10v16M14 10h6v11M8 9h2M8 13h2",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c1-5 15-5 16 0",
  users: "M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21c1-5 13-5 14 0M16 4.5a4 4 0 0 1 0 7M18 15c2 .8 3.5 2.5 4 6",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l5 5",
  chevron: "M9 6l6 6-6 6",
  check: "M5 12l5 5 9-10",
  queue: "M4 6h16M4 12h16M4 18h10",
  board: "M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z",
  compare: "M4 5h7v14H4zM13 5h7v14h-7z",
  pin: "M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11",
  chart: "M4 20V10M10 20V4M16 20v-7M21 20H3",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5",
  menu: "M4 6h16M4 12h16M4 18h16",
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-[1.125rem]" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 fill-none stroke-current stroke-[1.75] ${className}`} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
