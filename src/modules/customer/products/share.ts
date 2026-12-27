import { toast } from 'sonner';
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  } catch {
    toast.error('Clipboard unavailable. Please copy manually.');
  }
}
export async function share(title: string, url: string) {
  try {
    await navigator.share({ title, url });
    toast.success('Shared');
  } catch (error) {
    if (!(error instanceof Error && error.name === 'AbortError'))
      toast.error('Could not share this product. Try copying the link.');
  }
}
