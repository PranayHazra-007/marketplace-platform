import { toast } from 'sonner';

export async function copy(text: string, name = 'Code') {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(name + ' ' + text + ' copied');
  } catch {
    toast.error('The browser blocked copying. Select the text and copy it by hand.');
  }
}
