import { EntryList } from '../shared/components/Listing';
import { menuLocations } from '../shared/types/domain';

export default function NavigationMenus() {
  return (
    <EntryList
      kind="menu"
      section="navigation"
      title="Navigation menus"
      description="Header, mobile, mega and footer menus. A new version is published only when you choose to, and the live menu stays as it is until then."
      placeholder="Menu name or location"
      noun="menu"
      details={false}
      filters={{ type: menuLocations }}
    />
  );
}
