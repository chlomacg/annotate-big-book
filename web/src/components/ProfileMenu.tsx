import { Link } from 'react-router-dom';
import { BookOpen, LogOut } from 'lucide-react';
import ProfilePicture from './ProfilePicture';
import { Menu } from './ui/Menu';

const itemClass = 'flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-muted';

export function ProfileMenu({
  userId,
  name,
  handle,
  onLogOut,
}: {
  userId: string;
  name: string;
  handle: string;
  onLogOut: () => void;
}) {
  return (
    <Menu label="Your menu" className="absolute top-0 right-0 m-4" trigger={<ProfilePicture userId={userId} />}>
      <div className="border-b border-border px-3 py-2">
        <span className="block text-sm font-bold">{name}</span>
        <span className="block text-xs text-muted-foreground">@{handle}</span>
      </div>
      <Link to="/" className={itemClass}>
        <BookOpen className="size-4" /> Reader
      </Link>
      <button type="button" className={itemClass} onClick={onLogOut}>
        <LogOut className="size-4" /> Log out
      </button>
    </Menu>
  );
}
