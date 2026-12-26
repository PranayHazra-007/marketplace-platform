import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Brand } from '@/components/common/Brand';
import { MenuContent, MenuItem } from '@/components/ui/menu';
import { TooltipLabel } from '@/components/ui/tooltip';
import { adminNavigation } from '@/config/admin-navigation';
import { useCanOpen } from '@/shared/access-control/hooks/store';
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
  const [lastPath,setLastPath]=useState(pathname)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  if(lastPath!==pathname){
    setLastPath(pathname)
    if (pathname.startsWith('/admin/orders/')) setExpanded({...expanded, Sales:true, orders:true})
    if (pathname.startsWith('/admin/payments/')) setExpanded({...expanded, Sales:true, payments:true})
    if (pathname.startsWith('/admin/shipping/')) setExpanded({...expanded, Sales:true, shipping:true})
    if (pathname.startsWith('/admin/promotions/')) setExpanded({...expanded, Marketing:true, promotions:true})
    if (pathname.startsWith('/admin/cms/')) setExpanded({...expanded, Marketing:true, cms:true})
    if (pathname.startsWith('/admin/reviews/')) setExpanded({...expanded, Marketing:true, reviews:true})
    if (pathname.startsWith('/admin/notifications/')) setExpanded({...expanded, Marketing:true, notifications:true})
    if (pathname.startsWith('/admin/returns-refunds/')) setExpanded({...expanded, Sales:true, 'returns-refunds':true})
    if (pathname.startsWith('/admin/reports/')) setExpanded({...expanded, Business:true, reports:true})
    if (pathname.startsWith('/admin/customer-support/')) setExpanded({...expanded, Business:true, 'customer-support':true})
    if (pathname.startsWith('/admin/roles-permissions/')) setExpanded({...expanded, 'User Management':true, 'roles-permissions':true})
    if (pathname.startsWith('/admin/settings/')) setExpanded({...expanded, System:true, settings:true})
    if (pathname.startsWith('/admin/audit-logs/')) setExpanded({...expanded, System:true, 'audit-logs':true})
    if(pathname.startsWith('/admin/customers/')) setExpanded({...expanded,'User Management':true,customers:true})
  }
  const id = useId();
  const canOpen = useCanOpen();
  // One navigation config. A parent disappears when none of its pages may be opened.
  const navigation = adminNavigation
    .map((group) => ({
      ...group,
      items: group.items.flatMap((item) => {
        if (!item.children?.length) return canOpen('/admin/' + item.slug) ? [item] : [];
        const children = item.children.filter((child) => canOpen('/admin/' + child.slug));
        return children.length ? [{ ...item, children }] : [];
      }),
    }))
    .filter((group) => group.items.length);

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
        {navigation.map(({ label, icon: GroupIcon, items }, index) => {
          const current = items.some(({ slug, children }) => {
            const path = '/admin/' + slug;
            return pathname === path || pathname.startsWith(path + '/') ||
              Boolean(children?.some((child) => pathname === '/admin/' + child.slug || pathname.startsWith('/admin/' + child.slug + '/')));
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
                  {items.flatMap(({ slug, icon: Icon, label: itemLabel, children }) => [
                    <MenuItem key={slug} asChild>
                      <NavLink to={'/admin/' + slug}><Icon />{itemLabel}</NavLink>
                    </MenuItem>,
                    ...(children ?? []).map(({ slug: childSlug, icon: ChildIcon, label: childLabel }) => (
                      <MenuItem key={childSlug} asChild>
                        <NavLink to={'/admin/' + childSlug}><ChildIcon />{childLabel}</NavLink>
                      </MenuItem>
                    )),
                  ])}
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
                {items.map(({ slug, icon: Icon, label: itemLabel, children }) => {
                  if (children?.length) {
                    const nestedCurrent = children.some((child) => pathname === '/admin/' + child.slug || pathname.startsWith('/admin/' + child.slug + '/'));
                    const nestedOpen = expanded[slug] ?? nestedCurrent;
                    const nestedId = id + '-' + slug.replaceAll('/', '-');
                    return (
                      <div className="nav-nested-group" key={slug}>
                        <button
                          type="button"
                          className={cn('nav-link nav-nested-toggle', nestedCurrent && 'nav-current')}
                          aria-expanded={nestedOpen}
                          aria-controls={nestedId}
                          onClick={() => setExpanded((groups) => ({ ...groups, [slug]: !nestedOpen }))}
                        >
                          <Icon />
                          {!collapsed && <span>{itemLabel}</span>}
                          {!collapsed && (nestedOpen ? <ChevronDown /> : <ChevronRight />)}
                        </button>
                        <div className="nav-nested-items" id={nestedId} hidden={!nestedOpen}>
                          {children.map(({ slug: childSlug, icon: ChildIcon, label: childLabel }) => {
                            const childPath = '/admin/' + childSlug;
                            const link = (
                              <NavLink
                                to={childPath}
                                // A sibling "create" page must not also highlight its list.
                                end={children.some((c) => c.slug !== childSlug && pathname === '/admin/' + c.slug)}
                                key={childSlug}
                                className={({ isActive }) => cn('nav-link nav-child-link', isActive && 'nav-current')}
                                aria-label={collapsed ? childLabel : undefined}
                                onClick={onNavigate}
                              >
                                <ChildIcon />
                                {!collapsed && <span>{childLabel}</span>}
                              </NavLink>
                            );
                            return collapsed ? <TooltipLabel key={childSlug} label={childLabel}>{link}</TooltipLabel> : link;
                          })}
                        </div>
                      </div>
                    );
                  }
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
