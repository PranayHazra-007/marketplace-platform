import { ArrowRight, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { SearchInput } from '@/components/forms/SearchInput';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import { adminPages } from '@/config/admin-navigation';
import { useCanOpen } from '@/shared/access-control/hooks/store';

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const canOpen = useCanOpen();
  const pages = adminPages.filter(
    (page) => page.implemented && canOpen(page.path) && page.label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function updateOpen(value: boolean) {
    setOpen(value);
    if (!value) setQuery('');
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  return (
    <>
      <Button
        ref={trigger}
        variant="outline"
        className="global-search-trigger"
        aria-label="Search pages"
        onClick={() => updateOpen(true)}
      >
        <Search />
        <span>Search pages…</span>
        <kbd>Ctrl K</kbd>
      </Button>
      <DialogPanel
        open={open}
        onOpenChange={updateOpen}
        title="Search pages"
        description="Find an available administration page."
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          input.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        <div className="search-dialog-body">
          <SearchInput
            ref={input}
            aria-label="Find a page"
            placeholder="Search by page name…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {pages.length ? (
            <ul className="search-results">
              {pages.map(({ path, label, icon: Icon }) => (
                <li key={path}>
                  <Link to={path} onClick={() => updateOpen(false)}>
                    <Icon />
                    {label}
                    <ArrowRight />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="menu-message">No pages match your search.</p>
          )}
        </div>
      </DialogPanel>
    </>
  );
}
