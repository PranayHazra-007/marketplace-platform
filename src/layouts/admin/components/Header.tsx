import { Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePreferences } from '@/stores/preferences';
import { Breadcrumb } from './Breadcrumb';
import { GlobalSearch } from './GlobalSearch';
import { NotificationDropdown } from './NotificationDropdown';
import { UserMenu } from './UserMenu';
import type { Ref } from 'react';

export function Header({
  onMobileMenu,
  mobileTrigger,
}: {
  onMobileMenu: () => void;
  mobileTrigger: Ref<HTMLButtonElement>;
}) {
  const collapsed = usePreferences((state) => state.sidebarCollapsed);
  const toggleSidebar = usePreferences((state) => state.toggleSidebar);
  const theme = usePreferences((state) => state.theme);
  const toggleTheme = usePreferences((state) => state.toggleTheme);

  return (
    <header className="admin-header">
      <div className="header-leading">
        <Button
          variant="ghost"
          size="icon"
          className="desktop-sidebar-toggle"
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
        <Button
          ref={mobileTrigger}
          variant="ghost"
          size="icon"
          className="mobile-sidebar-toggle"
          onClick={onMobileMenu}
          aria-label="Open navigation"
        >
          <Menu />
        </Button>
        <Breadcrumb />
      </div>
      <div className="header-actions">
        <GlobalSearch />
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
        >
          {theme === 'light' ? <Moon /> : <Sun />}
        </Button>
        <NotificationDropdown />
        <span className="header-divider" />
        <UserMenu />
      </div>
    </header>
  );
}
