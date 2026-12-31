import { Link } from 'react-router-dom';
import { BookOpen, LogIn, LogOut, Menu as MenuIcon, MessagesSquare, Moon, Sun } from 'lucide-react';
import { FEED_PATH } from '../../../api/src/shared/routing';
import { authClient } from '@/lib/backend';
import { signOut } from '@/lib/auth';
import { useTheme } from '@/lib/theme';
import ProfilePicture from './ProfilePicture';
import { Menu } from './ui/Menu';

const itemClass = 'flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-muted';

/** The person's picture (or a hamburger when signed out), opening the site menu. */
export function AccountMenu({
  page,
  onLogIn,
  className = 'relative',
}: {
  page: 'reader' | 'feed';
  onLogIn: () => void;
  className?: string;
}) {
  const user = authClient.useSession().data?.user;
  const { dark, toggleTheme } = useTheme();

  return (
    <Menu
      label={user ? 'Your menu' : 'Menu'}
      className={`font-sans ${className}`}
      trigger={
        user ? (
          <ProfilePicture userId={user.id} />
        ) : (
          <span className="flex size-9 items-center justify-center rounded-full hover:bg-muted">
            <MenuIcon className="size-6" />
          </span>
        )
      }
    >
      {user && (
        <div className="border-b border-border px-3 py-2">
          <span className="block text-sm font-bold">{user.name}</span>
          <span className="block text-xs text-muted-foreground">@{user.username}</span>
        </div>
      )}
      {page === 'feed' ? (
        <Link to="/" className={itemClass}>
          <BookOpen className="size-4" /> Reader
        </Link>
      ) : (
        <Link to={FEED_PATH} className={itemClass}>
          <MessagesSquare className="size-4" /> Feed
        </Link>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        data-keep-open
        className={itemClass}
        onClick={toggleTheme}
      >
        {dark ? <Moon className="size-4" /> : <Sun className="size-4" />}
        <span className="flex-1 text-left">Dark mode</span>
        <span
          aria-hidden
          className={`flex h-5 w-9 items-center rounded-full border px-0.5 ${dark ? 'border-primary bg-primary' : 'border-input bg-muted'}`}
        >
          <span
            className={`size-3.5 rounded-full transition-transform ${dark ? 'translate-x-4 bg-primary-foreground' : 'bg-muted-foreground'}`}
          />
        </span>
      </button>
      {user ? (
        <button type="button" className={itemClass} onClick={signOut}>
          <LogOut className="size-4" /> Log out
        </button>
      ) : (
        <button type="button" className={itemClass} onClick={onLogIn}>
          <LogIn className="size-4" /> Log in
        </button>
      )}
    </Menu>
  );
}
