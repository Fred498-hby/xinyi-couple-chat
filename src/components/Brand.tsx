interface LogoMarkProps {
  size?: number;
  className?: string;
}

export function LogoMark({ size = 38, className }: LogoMarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M22 37.2C16.2 33.1 4.8 25.8 4.8 15.8C4.8 10.3 9 6 14.5 6C17.7 6 20.3 7.5 22 9.9C23.7 7.5 26.3 6 29.5 6C35 6 39.2 10.3 39.2 15.8C39.2 25.8 27.8 33.1 22 37.2Z"
        fill="var(--coral, #D9614C)"
      />
      <path
        d="M14.2 16.7C17 19.4 17 22.7 14.2 25.5M29.8 16.7C27 19.4 27 22.7 29.8 25.5"
        stroke="var(--cream, #FFF9F0)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="22" cy="21.2" r="1.9" fill="var(--cream, #FFF9F0)"
      />
    </svg>
  );
}

interface BrandProps {
  onClick?: () => void;
  light?: boolean;
  compact?: boolean;
  className?: string;
}

export function Brand({ onClick, light = false, compact = false, className = '' }: BrandProps) {
  const content = (
    <>
      <LogoMark size={compact ? 34 : 40} className="brand-mark" />
      <span className="brand-words">
        <span className="brand-name">心译</span>
        {!compact && <span className="brand-latin">XINYI</span>}
      </span>
    </>
  );
  const classes = `brand ${light ? 'brand--light' : ''} ${compact ? 'brand--compact' : ''} ${className}`.trim();

  if (onClick) {
    return (
      <button type="button" className={classes} onClick={onClick} aria-label="心译 · 返回首页">
        {content}
      </button>
    );
  }
  return <div className={classes}>{content}</div>;
}

export function GithubMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.55 0-.27-.01-1.18-.02-2.14-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.27-5.23-5.67 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.74 0c2.19-1.49 3.15-1.18 3.15-1.18.62 1.58.23 2.75.11 3.04.73.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.25 5.66.41.36.78 1.06.78 2.14 0 1.54-.01 2.78-.01 3.16 0 .3.21.66.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

