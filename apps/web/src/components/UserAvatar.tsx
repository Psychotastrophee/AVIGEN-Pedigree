import { useState } from 'react';
import type { AuthUser } from '../lib/api';
import { avatarHue, avatarSrc, initials } from '../lib/account';

/** A person's round profile photo, or their initials on a coloured disc. */
export default function UserAvatar({
  user,
  size = 36,
  className = '',
}: {
  user: Pick<AuthUser, 'id' | 'name' | 'avatarUrl'>;
  size?: number;
  className?: string;
}) {
  const src = avatarSrc(user);
  // Remember which address failed, so a newly uploaded photo is tried again.
  const [failed, setFailed] = useState<string | null>(null);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (src && failed !== src)
    return (
      <img
        className={`user-avatar ${className}`}
        src={src}
        alt=""
        width={size}
        height={size}
        style={style}
        onError={() => setFailed(src)}
      />
    );
  return (
    <span
      className={`user-avatar user-avatar-initials ${className}`}
      style={{ ...style, '--avatar-hue': avatarHue(user.id) } as React.CSSProperties}
      aria-hidden="true"
    >
      {initials(user.name)}
    </span>
  );
}
