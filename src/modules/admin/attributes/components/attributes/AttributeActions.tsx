import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { MenuContent, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { attributesPath } from '../../constants';
import { isChoice } from '../../utils/domain';
import type { Attribute, AttributeAction } from '../../types';

export function AttributeActions({
  item,
  action,
  duplicate,
}: {
  item: Attribute;
  action: (a: AttributeAction) => void;
  duplicate: () => void;
}) {
  const path = attributesPath + '/' + item.id;
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label={'Actions for ' + item.name}>
          <MoreHorizontal />
        </Button>
      </Dropdown.Trigger>
      <MenuContent>
        <MenuItem asChild>
          <Link to={path}>View details</Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to={path + '/edit'}>Edit attribute</Link>
        </MenuItem>
        {isChoice(item.inputType) && (
          <MenuItem asChild>
            <Link to={path + '/values'}>Manage values</Link>
          </MenuItem>
        )}
        <MenuItem asChild>
          <Link to={path + '#category-associations'}>View category associations</Link>
        </MenuItem>
        <MenuSeparator />
        <MenuItem permission="catalog.attributes.create" onSelect={duplicate}>Duplicate attribute</MenuItem>
        <MenuItem permission="catalog.attributes.update" onSelect={() => action(item.active ? 'deactivate' : 'activate')}>
          {item.active ? 'Deactivate' : 'Activate'}
        </MenuItem>
        <MenuItem permission="catalog.attributes.delete" className="logout-item" onSelect={() => action('delete')}>
          Delete attribute
        </MenuItem>
      </MenuContent>
    </Dropdown.Root>
  );
}
