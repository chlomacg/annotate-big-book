import { generateFromString } from 'generate-avatar';

/** A generated avatar. The same user id always gives the same picture. */
export default function ProfilePicture({ userId, className = 'w-9 h-9' }: { userId: string; className?: string }) {
  const svg = generateFromString(userId);
  return (
    <img src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`} alt="" className={`${className} rounded-full`} />
  );
}
