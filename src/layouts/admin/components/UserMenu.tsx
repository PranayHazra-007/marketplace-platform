import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { ChevronDown, LogOut, Moon, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '@/components/common/Avatar';
import { ConfirmationDialog } from '@/components/feedback/ConfirmationDialog';
import { MenuContent, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { adminProfilePage } from '@/config/admin-navigation';
import { useLogout } from '@/modules/admin/auth';
import { useProfile } from '@/modules/admin/profile/use-profile';
import { useAuthStore } from '@/stores/auth';
import { usePreferences } from '@/stores/preferences';

export function UserMenu() {
  const user = useAuthStore((state) => state.user);
  const { profile } = useProfile(user?.email);
  const theme = usePreferences((state) => state.theme);
  const toggleTheme = usePreferences((state) => state.toggleTheme);
  const logout = useLogout();
  const [confirm, setConfirm] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  if (!user) return null;
  const name = profile?.name ?? user.name;

  return (
    <>
      <Dropdown.Root>
        <Dropdown.Trigger className="user-trigger" ref={trigger} aria-label="Super Admin account">
          <Avatar name={name} src={profile?.avatar} />
          <span className="user-name">{name}</span>
          <ChevronDown />
        </Dropdown.Trigger>
        <MenuContent className="profile-menu">
          <div className="profile-info">
            <Avatar name={name} src={profile?.avatar} />
            <div>
              <strong>{name}</strong>
              <p>{user.email}</p>
            </div>
          </div>
          {profile?.statusMessage && <p className="profile-menu-status">{profile.statusMessage}</p>}
          <div className="profile-role">
            <ShieldCheck /> Super Admin{' '}
            <span>{user.status === 'ACTIVE' ? 'Active' : 'Suspended'}</span>
          </div>
          <MenuSeparator />
          <MenuItem asChild>
            <Link to={adminProfilePage.path}>
              <UserRound /> My profile
            </Link>
          </MenuItem>
          <MenuItem onSelect={toggleTheme}>
            {theme === 'light' ? <Moon /> : <Sun />}
            {theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          </MenuItem>
          <MenuSeparator />
          <MenuItem className="logout-item" onSelect={() => setConfirm(true)}>
            <LogOut /> Sign out
          </MenuItem>
        </MenuContent>
      </Dropdown.Root>
      <ConfirmationDialog
        open={confirm}
        onOpenChange={setConfirm}
        pending={logout.isPending}
        onConfirm={() => logout.mutate()}
        returnFocus={() => trigger.current?.focus()}
      />
    </>
  );
}
