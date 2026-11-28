export const AVATARS = ['🎮', '🦊', '🐙', '🐼', '🐧', '🦉', '🐳', '🌵', '🍄', '⭐', '🍕', '🐝'];
export const COLORS = ['#7c5cff', '#3ddc97', '#ffb703', '#ff5d8f', '#4cc9f0', '#f77f00'];

/**
 * Jedes Tier bewegt sich auf seine Art; die Keyframes stehen in styles.css
 * unter `.tier-<name>`. Icons, die keine Tiere sind, bleiben still.
 */
const TIER_ANIMATION: Record<string, string> = {
  '🦊': 'fuchs',
  '🐙': 'krake',
  '🐼': 'panda',
  '🐧': 'pinguin',
  '🦉': 'eule',
  '🐳': 'wal',
  '🐝': 'biene',
};

/**
 * Das Emoji eines Profils. Jede Erhöhung von `play` spielt die Animation
 * erneut ab: Der neue `key` baut das Element frisch auf, sonst liefe eine
 * CSS-Animation nur beim ersten Mal.
 */
export function AvatarEmoji({ avatar, play = 0 }: { avatar: string; play?: number }) {
  const animation = play > 0 ? TIER_ANIMATION[avatar] : undefined;
  return (
    <span key={play} className={animation ? `tier tier-${animation}` : 'tier'} aria-hidden="true">
      {avatar}
    </span>
  );
}

export function Avatar({ avatar, color, play }: { avatar: string; color: string; play?: number }) {
  return (
    <span className="profile-avatar" style={{ background: color }}>
      <AvatarEmoji avatar={avatar} play={play} />
    </span>
  );
}
