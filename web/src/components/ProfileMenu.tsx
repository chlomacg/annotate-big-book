import { DropdownMenu } from 'radix-ui';
import { Link } from 'react-router-dom';
import { BookOpen, LogOut } from 'lucide-react';
import ProfilePicture from './ProfilePicture';

const itemClass =
  'flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none data-highlighted:bg-muted';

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
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label="Your menu"
        className="absolute top-0 right-0 m-4 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <ProfilePicture userId={userId} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-44 rounded-lg border border-border bg-card p-1 text-card-foreground shadow-lg"
        >
          <DropdownMenu.Label className="px-3 py-2">
            <span className="block text-sm font-bold">{name}</span>
            <span className="block text-xs text-muted-foreground">@{handle}</span>
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item asChild className={itemClass}>
            <Link to="/">
              <BookOpen className="size-4" /> Reader
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item className={itemClass} onSelect={onLogOut}>
            <LogOut className="size-4" /> Log out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
