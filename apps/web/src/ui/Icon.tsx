/** Our own signs, all drawn with one line on a field of 20. */
const PATHS = {
  overview: 'M3 10l7-6 7 6v7h-5v-4H8v4H3z',
  assets: 'M3 5h14v10H3zM3 13l4-4 3 3 3-3 4 4',
  kits: 'M4 7h12l-1 10H5zM7 7a3 3 0 016 0',
  mockups: 'M6 2.5h8v15H6zM9 15h2',
  cinematics: 'M3 5h10v10H3zM13 9l4-2.5v7L13 11z',
  exports: 'M10 3v9M6.5 8.5L10 12l3.5-3.5M4 13v4h12v-4',
  undo: 'M7 5L3.5 8.5 7 12M4 8.5h7a4 4 0 010 8H8',
  redo: 'M13 5l3.5 3.5L13 12M16 8.5H9a4 4 0 000 8h3',
  next: 'M8 5l5 5-5 5',
  back: 'M12 5l-5 5 5 5',
  more: 'M5 10h.01M10 10h.01M15 10h.01',
  plus: 'M10 4v12M4 10h12',
  close: 'M5.5 5.5l9 9M14.5 5.5l-9 9',
  turn: 'M3.5 9c0-2 2.9-3.5 6.5-3.5s6.5 1.5 6.5 3.5-2.4 3.3-5.5 3.5M13 10l-2.2 2.5L13.5 15',
  hinge: 'M10 4v12M10 5l-6 2v8l6-1M10 5l6 2v8l-6-1',
  lean: 'M5 17h10M7 17l5.5-13M4.5 7.5C5.5 5 7.5 3.8 9.5 3.6M4.3 4.6l.2 2.9 2.8-.4',
}
export const Icon = ({ name, className = 'size-5 shrink-0' }: { name: keyof typeof PATHS; className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth={name === 'more' ? 2.8 : 1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d={PATHS[name]} />
  </svg>
)
