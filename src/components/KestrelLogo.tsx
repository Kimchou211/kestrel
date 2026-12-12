import React from 'react';

interface KestrelLogoProps {
  size?: 'sm' | 'md';
  withWordmark?: boolean;
}

export const KestrelLogo: React.FC<KestrelLogoProps> = ({
  size = 'md',
  withWordmark = true,
}) => (
  <span className={`kestrel-logo kestrel-logo-${size}`}>
    <img
      src="/logo-mark.png"
      alt="Kestrel"
      aria-hidden={withWordmark ? true : undefined}
      className="kestrel-logo-mark"
    />
    {withWordmark && <span className="kestrel-logo-wordmark">kestrel</span>}
  </span>
);
