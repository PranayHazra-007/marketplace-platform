import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '../../customers/shared/UI';
import { buildDocument, type DocumentContent } from './document-html';

export function DocumentDialog({
  content,
  close,
}: {
  content: DocumentContent;
  close: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const html = buildDocument(content);
  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    link.download =
      content.title.toLowerCase().replaceAll(' ', '-') + '-' + content.sections[0]?.code + '.html';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <Modal title={content.title + ' (demonstration)'} close={close}>
      <iframe
        ref={frame}
        title={content.title + ' preview'}
        srcDoc={html}
        className="h-[55dvh] w-full rounded-lg border bg-white"
      />
      <div className="cu-line">
        <Button onClick={() => frame.current?.contentWindow?.print()}>Print</Button>
        <Button variant="outline" onClick={download}>
          Download
        </Button>
        <Button variant="ghost" onClick={close}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
