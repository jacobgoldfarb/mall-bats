const urls = import.meta.glob('../assets/icons/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const ICONS = Object.fromEntries(Object.entries(urls).map(([path, url]) => [path.split('/').pop()!.replace('.png', ''), url]));

export function Icon({ name, size = 32 }: { name: string; size?: number }) {
  return <img class="icon" src={ICONS[name]} width={size} height={size} alt="" draggable={false} />;
}

const skills = {
  stealth: [
    '#b28dff',
    'M1 6h2V4h3V3h4v2H6v1H4v4H2V8H1zm12-4h2v2h-2v2h-2v2H9v2H7v2H5v2H3v-2h2v-2h2V8h2V6h2V4h2zm0 5h2v3h-2v2h-3v1H7v-2h3V9h3z',
  ],
  charm: ['#ff6db3', 'M1 4h2V2h4v2h2V2h4v2h2v5h-2v2h-2v2H9v2H7v-2H5v-2H3V9H1zm2 1v2h2V5z'],
  handy: ['#ffc93e', 'M10 1h2v2h-2v3h3V4h2v4h-2v2H9l-5 5H1v-3l5-5V4h2V2h2zM3 12v1h1v-1z'],
};
export function SkillIcon({ stat }: { stat: keyof typeof skills }) {
  const [color, path] = skills[stat];
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" shape-rendering="crispEdges" style={{ verticalAlign: 'middle' }} role="img"
      aria-label={stat}
    >
      <title>{stat}</title>
      <path fill={color} fill-rule="evenodd" d={path} />
    </svg>
  );
}
