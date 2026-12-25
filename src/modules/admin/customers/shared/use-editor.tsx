import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { UnsavedWarning } from '@/modules/admin/attributes/components/Common';
import { useSave } from './service';
import { root, type Command } from './domain';
export function useEditor(dirty: boolean) {
  const committed = useRef(false),
    save = useSave(),
    nav = useNavigate();
  return {
    warning: <UnsavedWarning dirty={dirty} pending={save.isPending} committed={committed} />,
    pending: save.isPending,
    submit: (cmd: Command, path: string) =>
      save.mutate(cmd, {
        onSuccess: (r) => {
          committed.current = true;
          nav(root + path + r.id, { replace: true });
        },
      }),
  };
}
