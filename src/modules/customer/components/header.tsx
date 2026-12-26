import { useLogout } from '../auth/hooks';
import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, NavLink } from 'react-router-dom';
import * as Menu from '@radix-ui/react-dropdown-menu';
import {
  ChevronDown,
  Heart,
  House,
  LayoutGrid,
  MapPin,
  Menu as Bars,
  Search,
  ShoppingBag,
  UserRound,
  X,
} from 'lucide-react';
import { useCustomer } from '../stores/customer';
import { Container, Logo, ResponsiveDrawer } from './common';
import type { Category, Config, LinkItem, Announcement } from '../types';
function Popover({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    <Menu.Root>
      <Menu.Trigger asChild>{trigger}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="sf sf-pop" collisionPadding={12} sideOffset={8}>
          {children}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
function CategoryLinks({ list, level = 0 }: { list: Category[]; level?: number }) {
  return list.map((c) => (
    <div key={c.slug}>
      <Menu.Item asChild>
        <Link data-level={level} to={'/category/' + c.slug}>
          {c.name}
        </Link>
      </Menu.Item>
      <CategoryLinks list={c.children} level={level + 1} />
    </div>
  ));
}
function Branch({ item }: { item: Category }) {
  const link = <Link to={'/category/' + item.slug}>{item.name}</Link>;
  return item.children.length ? (
    <details>
      <summary>{item.name}</summary>
      <div>
        {link}
        {item.children.map((c) => (
          <Branch key={c.slug} item={c} />
        ))}
      </div>
    </details>
  ) : (
    link
  );
}
function Account() {
  const session = useCustomer((s) => s.session),
    logout = useLogout();
  return (
    <Popover
      trigger={
        <button aria-label="Account" className="sf-flex">
          <UserRound />
          <span className="ca-name">{session?.name || 'Account'}</span>
          <ChevronDown size={14} />
        </button>
      }
    >
      {session ? (
        <>
          <Menu.Item asChild>
            <Link to="/account">My account</Link>
          </Menu.Item>
          {['My orders', 'Wishlist', 'Saved addresses', 'Customer support'].map((label) => (
            <Menu.Item disabled key={label}>
              {label}
              <small>Coming soon</small>
            </Menu.Item>
          ))}
          <Menu.Item disabled={logout.isPending} onSelect={() => logout.mutate()}>
            Log out
          </Menu.Item>
        </>
      ) : (
        <>
          <Menu.Item asChild>
            <Link to="/login">Sign in</Link>
          </Menu.Item>
          <Menu.Item asChild>
            <Link to="/register">Create account</Link>
          </Menu.Item>
        </>
      )}
    </Popover>
  );
}
function Delivery() {
  const [open, toggle] = useState(false),
    { location, set } = useCustomer();
  return (
    <ResponsiveDrawer
      center
      title="Delivery location"
      open={open}
      set={toggle}
      trigger={
        <button className="sf-flex sf-location">
          <MapPin />
          {location || 'Set location'}
          <ChevronDown size={15} />
        </button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          set({ location: String(new FormData(e.currentTarget).get('pin')) });
          toggle(false);
        }}
      >
        <label>
          Preferred delivery PIN code
          <input
            name="pin"
            pattern="[1-9][0-9]{5}"
            inputMode="numeric"
            maxLength={6}
            required
            defaultValue={location}
          />
        </label>
        <p>Saved on this device. Delivery availability isn’t checked yet.</p>
        <div className="sf-flex">
          <button className="sf-button">Save location</button>
          {location && (
            <button
              type="button"
              onClick={() => {
                set({ location: '' });
                toggle(false);
              }}
            >
              Clear
            </button>
          )}
        </div>
      </form>
    </ResponsiveDrawer>
  );
}
function SearchForm() {
  const { search, set } = useCustomer(),
    nav = useNavigate(),
    input = useRef<HTMLInputElement>(null);
  return (
    <form
      role="search"
      className="sf-search"
      onSubmit={(e) => {
        e.preventDefault();
        if (search.trim()) nav('/search?q=' + encodeURIComponent(search.trim()));
      }}
    >
      <input
        aria-label="Search products (preview)"
        ref={input}
        value={search}
        onChange={(e) => set({ search: e.target.value })}
        placeholder="Search products (preview)"
        maxLength={120}
        required
      />
      {search && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            set({ search: '' });
            input.current?.focus();
          }}
        >
          <X size={18} />
        </button>
      )}
      <button aria-label="Preview search" disabled={!search.trim()}>
        <Search size={20} />
      </button>
    </form>
  );
}
function Counter({ cart = false }: { cart?: boolean }) {
  const count = useCustomer((s) => (cart ? s.cartCount : s.wishlistCount)),
    name = cart ? 'Cart' : 'Wishlist';
  return (
    <button
      disabled
      title={name + ' coming soon'}
      aria-label={name + ', ' + count + ' items, coming soon'}
      className="sf-counter"
    >
      {cart ? <ShoppingBag /> : <Heart />}
      <small>{count}</small>
    </button>
  );
}
export function AnnouncementBar({ items }: { items: Announcement[] }) {
  const { dismissed, set } = useCustomer(),
    a = items.find((x) => x.active && x.id !== dismissed);
  return a ? (
    <aside className="sf-flex sf-announcement">
      {a.message}
      {a.link && <Link to={a.link.to}>{a.link.title}</Link>}
      {a.dismissible && (
        <button aria-label="Dismiss announcement" onClick={() => set({ dismissed: a.id })}>
          <X size={16} />
        </button>
      )}
    </aside>
  ) : null;
}
export function Header({
  config,
  items,
  links,
}: {
  config: Config;
  items: Category[];
  links: LinkItem[];
}) {
  const { drawer, set } = useCustomer(),
    path = useLocation();
  useEffect(() => {
    set({ drawer: false });
  }, [path, set]);
  return (
    <header className="sf-top">
      <Container>
        <div className="sf-head">
          <div className="sf-mobile">
            <ResponsiveDrawer
              open={drawer}
              set={(drawer) => set({ drawer })}
              title={config.name}
              trigger={
                <button aria-label="Open menu">
                  <Bars />
                </button>
              }
            >
              <nav aria-label="Mobile menu">
                <Link to="/">Home</Link>
                <Link to="/brands">Brands</Link>
                <Link to="/products">All products</Link>
                <Link to="/categories">All categories</Link>
                {items.map((c) => (
                  <Branch key={c.slug} item={c} />
                ))}
              </nav>
              <Delivery />
            </ResponsiveDrawer>
          </div>
          <Logo config={config} />
          <SearchForm />
          <div className="sf-flex sf-actions">
            <div className="sf-desktop">
              <Delivery />
            </div>
            <Account />
            <div className="sf-desktop">
              <Counter />
            </div>
            <Counter cart />
          </div>
        </div>
        <nav aria-label="Shop" className="sf-desktop sf-nav">
          <Popover
            trigger={
              <button className="sf-flex">
                <LayoutGrid size={18} />
                All categories
                <ChevronDown size={14} />
              </button>
            }
          >
            <Menu.Item asChild>
              <Link to="/categories">View all categories</Link>
            </Menu.Item>
            <CategoryLinks list={items} />
          </Popover>
          {links.slice(0, 6).map((l) => {
            const item = items.find((i) => l.to === '/category/' + i.slug);
            return item?.children.length ? (
              <Popover
                key={l.to}
                trigger={
                  <button className="sf-flex">
                    {l.title}
                    <ChevronDown size={14} />
                  </button>
                }
              >
                <Menu.Item asChild>
                  <Link to={l.to}>All {l.title}</Link>
                </Menu.Item>
                <CategoryLinks list={item.children} />
              </Popover>
            ) : (
              <Link to={l.to} key={l.to}>
                {l.title}
              </Link>
            );
          })}
          <Link to="/brands">Brands</Link>
          <Link to="/products">All products</Link>
        </nav>
      </Container>
    </header>
  );
}
export function BottomBar() {
  const count = useCustomer((s) => s.cartCount),
    pathname = useLocation().pathname;
  return (
    <nav aria-label="Mobile shortcuts" className="sf-mobile sf-bottom">
      <NavLink to="/">
        <House />
        Home
      </NavLink>
      <NavLink
        to="/categories"
        className={pathname.startsWith('/category/') ? 'active' : undefined}
      >
        <LayoutGrid />
        Categories
      </NavLink>
      <button disabled>
        <Heart />
        Wishlist
      </button>
      <button disabled>
        <ShoppingBag />
        Cart ({count})
      </button>
      <Account />
    </nav>
  );
}
