import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Brand } from '@/components/common/Brand';
import { MenuContent, MenuItem } from '@/components/ui/menu';
import { TooltipLabel } from '@/components/ui/tooltip';
import { adminNavigation } from '@/config/admin-navigation';
import { env } from '@/config/env';
import { cn } from '@/lib/utils';

export function Sidebar({
  collapsed = false,
  mobile = false,
  onNavigate,
}: {
  collapsed?: boolean;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const id = useId();

  return (
    <div className={cn('sidebar', collapsed && 'sidebar-collapsed', mobile && 'sidebar-mobile')}>
      {!mobile && (
        <Link
          className="sidebar-brand"
          to="/admin/dashboard"
          aria-label={env.appName + ' dashboard'}
        >
          <Brand compact={collapsed} />
        </Link>
      )}
      <nav className="sidebar-nav" aria-label="Admin navigation">
        {adminNavigation.map(({ label, icon: GroupIcon, items }, index) => {
          const current = items.some(({ slug }) => {
            const path = '/admin/' + slug;
            return pathname === path || pathname.startsWith(path + '/');
          });
          if (collapsed && items.length > 1) {
            return (
              <Dropdown.Root key={label}>
                <TooltipLabel label={label}>
                  <Dropdown.Trigger
                    className={cn('nav-link', current && 'nav-current')}
                    aria-label={label}
                  >
                    <GroupIcon />
                  </Dropdown.Trigger>
                </TooltipLabel>
                <MenuContent side="right" align="start">
                  <div className="menu-heading">{label}</div>
                  {items.map(({ slug, icon: Icon, label: itemLabel }) => (
                    <MenuItem key={slug} asChild>
                      <NavLink to={'/admin/' + slug}>
                        <Icon />
                        {itemLabel}
                      </NavLink>
                    </MenuItem>
                  ))}
                </MenuContent>
              </Dropdown.Root>
            );
          }
          const open = expanded[label] ?? (current || index < 3);
          const childrenId = id + '-' + index;
          return (
            <div className="nav-group" key={label}>
              {items.length === 1 ? (
                !collapsed && <div className="nav-heading">{label}</div>
              ) : (
                <button
                  className="nav-heading nav-group-toggle"
                  type="button"
                  aria-controls={childrenId}
                  aria-expanded={open}
                  onClick={() => setExpanded((groups) => ({ ...groups, [label]: !open }))}
                >
                  {label}
                  {open ? <ChevronDown /> : <ChevronRight />}
                </button>
              )}
              <div hidden={items.length > 1 && !open} id={childrenId}>
                {items.map(({ slug, icon: Icon, label: itemLabel }) => {
                  const link = (
                    <NavLink
                      to={'/admin/' + slug}
                      key={slug}
                      className={({ isActive }) => cn('nav-link', isActive && 'nav-current')}
                      aria-label={collapsed ? itemLabel : undefined}
                      onClick={onNavigate}
                    >
                      <Icon />
                      {!collapsed && <span>{itemLabel}</span>}
                    </NavLink>
                  );
                  return collapsed ? (
                    <TooltipLabel key={slug} label={itemLabel}>
                      {link}
                    </TooltipLabel>
                  ) : (
                    link
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
      {!collapsed && env.mockApi && (
        <div className="sidebar-footer">
          <span /> {env.workspaceLabel}
        </div>
      )}
    </div>
  );
}
