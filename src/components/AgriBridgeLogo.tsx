interface AgriBridgeLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'light';
}

export function AgriBridgeLogo({
  className = '',
  size = 'md',
  variant = 'default',
}: AgriBridgeLogoProps) {
  const dims =
    size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';

  const bgFill = variant === 'light' ? '#164632' : '#123B2A';
  const leafFill = '#16834B';
  const goldFill = '#E5AD42';
  const petalFill = '#F8F7F0';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`${dims} shrink-0 ${className}`}
    >
      <rect width="64" height="64" rx="14" fill={bgFill} />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="12.5"
        stroke={goldFill}
        strokeOpacity="0.3"
        strokeWidth="1.5"
      />
      {/* Basal Agricultural Leaves */}
      <path d="M32 46C25 43 16 36.5 14.5 25.5C22.8 26.5 29 31.8 32 40Z" fill={leafFill} />
      <path d="M32 46C39 43 48 36.5 49.5 25.5C41.2 26.5 35 31.8 32 40Z" fill={leafFill} />
      {/* Botanical Blossom Petals */}
      <path d="M32 35.5C27.5 28.8 26.8 18.2 32 11.5C37.2 18.2 36.5 28.8 32 35.5Z" fill={goldFill} />
      <path
        d="M30 37C22.8 33.2 17 25 19 16.5C25.8 19.5 29.5 27.2 30 37Z"
        fill={petalFill}
        fillOpacity="0.95"
      />
      <path
        d="M34 37C41.2 33.2 47 25 45 16.5C38.2 19.5 34.5 27.2 34 37Z"
        fill={petalFill}
        fillOpacity="0.95"
      />
      {/* Supply Chain Bridge Arch */}
      <path
        d="M12.5 44.5C21.2 39.2 42.8 39.2 51.5 44.5"
        stroke={goldFill}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M16 49.5H48"
        stroke={petalFill}
        strokeOpacity="0.88"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="32" cy="29.5" r="2.6" fill={bgFill} stroke={goldFill} strokeWidth="1.4" />
    </svg>
  );
}
