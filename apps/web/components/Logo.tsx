export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={light ? '#fff' : '#0b6b4f'} />
        <path d="M18.5 5 9 18h6l-1.5 9L23 14h-6l1.5-9z" fill={light ? '#0b6b4f' : '#f5b301'} />
      </svg>
      <span className={`text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>EVShare</span>
    </span>
  );
}
