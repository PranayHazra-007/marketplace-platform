import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Modal } from '../../../customers/shared/UI';
import { priorities, statuses } from '../../constants';
import { useSend } from '../../hooks/use-support';
import { slaPolicySchema } from '../../schemas';
import type { SLAPolicy } from '../../types';

type Input = Omit<SLAPolicy, 'id'>;
const blank: Input = {
  name: '',
  priority: 'Medium',
  category: '',
  responseMinutes: 240,
  resolutionMinutes: 2880,
  businessHours: true,
  pauseOn: ['Awaiting Customer Response'],
  warnPercent: 75,
  autoEscalate: false,
  escalateLevel: 2,
  active: true,
};

export function PolicyDialog({
  policy,
  categories,
  close,
}: {
  policy?: SLAPolicy;
  categories: string[];
  close: () => void;
}) {
  const send = useSend();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Input>({ resolver: zodResolver(slaPolicySchema), defaultValues: policy ?? blank });
  const number = (
    key: 'responseMinutes' | 'resolutionMinutes' | 'warnPercent' | 'escalateLevel',
    title: string,
  ) => (
    <label>
      {title}
      <input type="number" {...register(key, { valueAsNumber: true })} />
      {errors[key] && <span role="alert">{errors[key]?.message}</span>}
    </label>
  );
  return (
    <Modal title={policy ? 'Edit ' + policy.name : 'New SLA policy'} close={close}>
      <form
        className="cu"
        noValidate
        onSubmit={handleSubmit((data) =>
          send.mutate({ action: 'policy', id: policy?.id ?? '', data }, { onSuccess: close }),
        )}
      >
        <div className="cu-fields">
          <label>
            Policy name
            <input {...register('name')} />
            {errors.name && <span role="alert">{errors.name.message}</span>}
          </label>
          <label>
            Priority
            <select {...register('priority')}>
              {priorities.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Ticket category
            <select {...register('category')}>
              <option value="">All categories</option>
              {categories.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {number('responseMinutes', 'First response (minutes)')}
          {number('resolutionMinutes', 'Resolution (minutes)')}
          {number('warnPercent', 'Warn at (% of target)')}
          {number('escalateLevel', 'Escalate to level (2–4)')}
        </div>
        <fieldset className="cu-line">
          <legend>Pause while</legend>
          {statuses
            .filter((s) => s.startsWith('Awaiting'))
            .map((s) => (
              <label className="cu-check" key={s}>
                <input type="checkbox" value={s} {...register('pauseOn')} />
                {s}
              </label>
            ))}
        </fieldset>
        {(
          [
            ['businessHours', 'Count business hours only'],
            ['autoEscalate', 'Escalate on breach'],
            ['active', 'Active'],
          ] as const
        ).map(([key, title]) => (
          <label className="cu-check" key={key}>
            <input type="checkbox" {...register(key)} />
            {title}
          </label>
        ))}
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending}>
            Save
          </Button>
          <Button type="button" variant="outline" onClick={() => reset()}>
            Reset
          </Button>
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
