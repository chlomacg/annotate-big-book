import { CloseButton, Field, Label } from '@headlessui/react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  LogIn,
  LogOut,
  Menu as MenuIcon,
  MessagesSquare,
  Moon,
  Sun,
  User,
  Settings,
  UserPlus,
} from 'lucide-react';
import { profilePath } from '@/lib/paths';
import { FEED_PATH } from '../../../api/src/shared/routing';
import { authClient, trpc } from '@/lib/backend';
import { useQuery } from '@tanstack/react-query';
import { signOut } from '@/lib/auth';
import { useTheme } from '@/lib/theme';
import ProfilePicture from './ProfilePicture';
import { Menu } from './ui/Menu';
import { Toggle } from './ui/Toggle';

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
  const requests = useQuery(
    trpc.user.requestCount.queryOptions(undefined, { enabled: !!user?.username, meta: { inline: true } }),
  );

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
      {user?.username && (
        <CloseButton as={Link} to={profilePath(user.username)} className={itemClass}>
          <User className="size-4" /> Your profile
        </CloseButton>
      )}
      {user?.username && !!requests.data && (
        <CloseButton as={Link} to={`${profilePath(user.username)}/follows?tab=requests`} className={itemClass}>
          <UserPlus className="size-4" /> Follow requests ({requests.data})
        </CloseButton>
      )}
      {user?.username && (
        <CloseButton as={Link} to="/settings" className={itemClass}>
          <Settings className="size-4" /> Settings
        </CloseButton>
      )}
      {page === 'feed' ? (
        <CloseButton as={Link} to="/" className={itemClass}>
          <BookOpen className="size-4" /> Reader
        </CloseButton>
      ) : (
        <CloseButton as={Link} to={FEED_PATH} className={itemClass}>
          <MessagesSquare className="size-4" /> Feed
        </CloseButton>
      )}
      <Field className={itemClass}>
        {dark ? <Moon className="size-4" /> : <Sun className="size-4" />}
        <Label className="flex-1 cursor-pointer whitespace-nowrap">Dark mode</Label>
        <Toggle state={dark} onToggle={toggleTheme} />
      </Field>
      {user ? (
        <CloseButton className={itemClass} onClick={signOut}>
          <LogOut className="size-4" /> Log out
        </CloseButton>
      ) : (
        <CloseButton className={itemClass} onClick={onLogIn}>
          <LogIn className="size-4" /> Log in
        </CloseButton>
      )}
    </Menu>
  );
}
