import { Controller, useFormContext } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Picker, type Choice } from '../../../promotions/shared/UI';

/** A multiple choice whose order matters. The chosen items can be moved with buttons, so no mouse is needed. */
export function OrderedPicker({
  name,
  title,
  options,
  note,
  limit = 0,
}: {
  name: string;
  title: string;
  options: Choice[];
  note?: string;
  limit?: number;
}) {
  const { control } = useFormContext();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const value = (field.value as string[]) ?? [];
        const move = (i: number, d: number) => {
          const next = value.slice();
          const [x] = next.splice(i, 1);
          next.splice(i + d, 0, x);
          field.onChange(next);
        };
        return (
          <div className="grid gap-2">
            <Picker
              title={title}
              options={options}
              value={value}
              set={field.onChange}
              note={note}
              limit={limit}
            />
            {value.length > 1 && (
              <ol className="grid gap-1" aria-label={title + ' order'}>
                {value.map((id, i) => (
                  <li key={id} className="cu-line">
                    <span>
                      {i + 1}. {options.find((o) => o.id === id)?.name ?? id}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={i === 0}
                      aria-label={'Move ' + (options.find((o) => o.id === id)?.name ?? id) + ' up'}
                      onClick={() => move(i, -1)}
                    >
                      Up
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={i === value.length - 1}
                      aria-label={
                        'Move ' + (options.find((o) => o.id === id)?.name ?? id) + ' down'
                      }
                      onClick={() => move(i, 1)}
                    >
                      Down
                    </Button>
                  </li>
                ))}
              </ol>
            )}
          </div>
        );
      }}
    />
  );
}
