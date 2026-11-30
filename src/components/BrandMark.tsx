import React from 'react';

export function RwandaInLogo({
  variant = 'color',
  className = '',
}: {
  variant?: 'color' | 'white' | 'monochrome' | 'admin-badge';
  className?: string;
}) {
  if (variant === 'admin-badge') {
    return (
      <span className={`inline-flex items-center gap-2 select-none ${className}`}>
        <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#ED087A] text-white font-display font-extrabold text-sm tracking-tight shadow-xs">
          in
        </span>
        <span className="font-display font-extrabold text-white tracking-tight text-base">
          Rwanda <span className="text-[#EFB927]">in</span>
        </span>
      </span>
    );
  }

  if (variant === 'white') {
    return (
      <span className={`inline-flex items-center gap-1.5 select-none font-display font-extrabold tracking-tight text-white ${className}`}>
        <span>Rwanda</span>
        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#ED087A] text-white text-[0.78em] leading-none font-extrabold">
          in
        </span>
      </span>
    );
  }

  if (variant === 'monochrome') {
    return (
      <span className={`inline-flex items-center gap-1.5 select-none font-display font-extrabold tracking-tight text-[#202B33] ${className}`}>
        <span>Rwanda</span>
        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#202B33] text-white text-[0.78em] leading-none font-extrabold">
          in
        </span>
      </span>
    );
  }

  return (
    <img
      src="/assets/aistudio/Rwanda_in_logo_v1.1_52bc3ac7.svg"
      alt="Rwanda in"
      className={`h-8 sm:h-9 w-auto object-contain select-none ${className}`}
    />
  );
}

export function DashboardIllustration({ className = 'w-28 h-24' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="16" y="18" width="84" height="72" rx="10" fill="#FFFFFF" fillOpacity="0.92" />
      <rect x="28" y="30" width="38" height="7" rx="3.5" fill="#202B33" fillOpacity="0.85" />
      <rect x="28" y="43" width="58" height="5" rx="2.5" fill="#202B33" fillOpacity="0.22" />
      <rect x="28" y="53" width="46" height="5" rx="2.5" fill="#202B33" fillOpacity="0.22" />
      <rect x="28" y="66" width="16" height="14" rx="3" fill="#439839" />
      <rect x="49" y="62" width="16" height="18" rx="3" fill="#5684FF" />
      <rect x="70" y="56" width="16" height="24" rx="3" fill="#ED087A" />
      <circle cx="110" cy="36" r="17" fill="#202B33" />
      <path
        d="M103 36.5L108 41.5L117.5 31"
        stroke="#EFB927"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EmptyStateIllustration({
  kind = 'articles',
  className = 'w-24 h-24',
}: {
  kind?: 'articles' | 'search' | 'upload';
  className?: string;
}) {
  if (kind === 'search') {
    return (
      <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
        <circle cx="44" cy="42" r="24" stroke="#6D788E" strokeWidth="3.5" fill="#F7F7F7" />
        <path d="M62 60L78 76" stroke="#202B33" strokeWidth="5" strokeLinecap="round" />
        <path d="M35 42H53" stroke="#ED087A" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'upload') {
    return (
      <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
        <rect x="14" y="22" width="68" height="52" rx="8" fill="#F7F7F7" stroke="#CBD5E1" strokeWidth="2.5" />
        <path d="M48 60V36M48 36L39 45M48 36L57 45" stroke="#5684FF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="32" cy="36" r="4" fill="#EFB927" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
      <rect x="18" y="16" width="60" height="64" rx="8" fill="#F7F7F7" stroke="#CBD5E1" strokeWidth="2.5" />
      <rect x="28" y="28" width="40" height="6" rx="3" fill="#439839" />
      <rect x="28" y="42" width="34" height="5" rx="2.5" fill="#CBD5E1" />
      <rect x="28" y="53" width="28" height="5" rx="2.5" fill="#CBD5E1" />
      <rect x="28" y="64" width="20" height="5" rx="2.5" fill="#ED087A" fillOpacity="0.65" />
    </svg>
  );
}

export function AuthorAvatar({
  src,
  name,
  size = 'sm',
  fallbackInitials = false,
  className = '',
}: {
  src?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  fallbackInitials?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  const sizeClass =
    size === 'xs'
      ? 'w-4 h-4 text-[9px]'
      : size === 'md'
      ? 'w-7 h-7 text-xs'
      : size === 'lg'
      ? 'w-14 h-14 text-lg'
      : 'w-5 h-5 text-[10px]';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name ? `${name} profile` : 'Profile thumbnail'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-gray-200 bg-gray-100 shrink-0 inline-block align-middle ${className}`}
      />
    );
  }

  if (!fallbackInitials) {
    return null;
  }

  const initial = (name || 'U').trim().charAt(0).toUpperCase() || 'U';
  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} rounded-full bg-[#202B33] text-white font-bold inline-flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {initial}
    </span>
  );
}
