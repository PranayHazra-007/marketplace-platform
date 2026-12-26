import { Bold, Italic, Link2, List } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { safeAction, sanitizeRich } from '../utils/render';

export type RichHandle = { insert: (text: string) => void };
/**
 * A small editor for email text. The result is always cleaned, so only a short list of tags and safe
 * links can be saved.
 * shortcut: it uses execCommand, which browsers keep but no longer develop. Replace it with a real editor library when needed.
 */
export const RichEditor = forwardRef<
  RichHandle,
  { value: string; onChange: (html: string) => void; label?: string; onFocus?: () => void }
>(function RichEditor({ value, onChange, label = 'Email body', onFocus }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState<string | null>(null);
  const saved = useRef<Range | null>(null);
  useEffect(() => {
    if (box.current && box.current.innerHTML !== value) box.current.innerHTML = sanitizeRich(value);
  }, [value]);
  useImperativeHandle(ref, () => ({
    insert: (text) => {
      box.current?.focus();
      document.execCommand('insertText', false, text);
      if (box.current) onChange(sanitizeRich(box.current.innerHTML));
    },
  }));
  const run = (cmd: string, arg?: string) => {
    box.current?.focus();
    document.execCommand(cmd, false, arg);
    if (box.current) onChange(sanitizeRich(box.current.innerHTML));
  };
  return (
    <div className="grid gap-1">
      <span>{label}</span>
      <div className="cu-line" role="toolbar" aria-label="Formatting">
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Bold"
          onClick={() => run('bold')}
        >
          <Bold />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Italic"
          onClick={() => run('italic')}
        >
          <Italic />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Bulleted list"
          onClick={() => run('insertUnorderedList')}
        >
          <List />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Link"
          onClick={() => {
            const sel = window.getSelection();
            saved.current = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
            setLink('');
          }}
        >
          <Link2 />
        </Button>
      </div>
      {link !== null && (
        <div className="cu-line">
          <input
            aria-label="Link address"
            placeholder="https://, mailto:, tel: or a path"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
          <Button
            type="button"
            size="sm"
            disabled={!link || !safeAction(link)}
            onClick={() => {
              const sel = window.getSelection();
              if (saved.current && sel) {
                sel.removeAllRanges();
                sel.addRange(saved.current);
              }
              run('createLink', link);
              setLink(null);
            }}
          >
            Apply link
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setLink(null)}>
            Cancel
          </Button>
        </div>
      )}
      <div
        ref={box}
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        tabIndex={0}
        onFocus={onFocus}
        onInput={() => box.current && onChange(sanitizeRich(box.current.innerHTML))}
        onBlur={() => box.current && onChange(sanitizeRich(box.current.innerHTML))}
        style={{
          minHeight: 140,
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: 10,
          overflow: 'auto',
        }}
      />
    </div>
  );
});
