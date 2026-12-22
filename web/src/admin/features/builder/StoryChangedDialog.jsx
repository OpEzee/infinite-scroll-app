import { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { errorMessage } from '../../lib/api.js';
import { formatDate } from '../../lib/utils.js';

/** "at 10:42", or "on 21 Dec 2026 at 10:42" when it was not today. */
function when(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === new Date().toDateString() ? ` at ${time}` : ` on ${formatDate(iso)} at ${time}`;
}

function message({ action, savedByYou, savedByName, savedAt }, dirty) {
  const who = savedByYou ? 'You saved this story in another tab or device' : `${savedByName || 'Someone else'} saved this story`;
  return [
    `${who}${when(savedAt)}.`,
    (dirty || action === 'save') && 'Your latest changes are not saved.',
    action === 'publish' && 'The story was not published.',
  ].filter(Boolean).join(' ');
}

/**
 * Shown when a save or publish was refused because the story was saved elsewhere meanwhile.
 * It closes only through a choice; if one fails it stays, and so do the edits. When the copy
 * lacks pictures it names them before opening the copy.
 */
export default function StoryChangedDialog({ conflict, dirty, uploading, onSaveCopy, onOpenCopy, onLoadLatest }) {
  const [running, setRunning] = useState(null); // 'copy' | 'latest'
  const [error, setError] = useState('');
  const [copy, setCopy] = useState(null); // the saved copy, when pictures are missing from it

  const choose = async (kind, fn) => {
    setRunning(kind);
    setError('');
    try {
      const result = await fn();
      if (result?.missing) setCopy(result);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRunning(null);
    }
  };

  if (copy) {
    const one = copy.missing.length === 1;
    return (
      <Modal
        key="copy"
        open
        closable={false}
        title={one ? 'A picture is missing from your copy' : `${copy.missing.length} pictures are missing from your copy`}
        description={`Your version is saved as “${copy.title}”. ${one ? 'This picture' : 'These pictures'} could not be loaded, most likely because the other version no longer uses ${one ? 'it' : 'them'} and the file was deleted. Replace ${one ? 'it' : 'them'} in step 1 of the copy.`}
        footer={<Button variant="primary" onClick={() => onOpenCopy(copy)} data-autofocus>Open the copy</Button>}
      >
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink-100">
          {copy.missing.map((name) => <li key={name} className="first-letter:uppercase">{name}</li>)}
        </ul>
      </Modal>
    );
  }

  const locked = !!running || uploading;
  return (
    <Modal
      open
      closable={false}
      title="There is a newer version of this story"
      description={message(conflict, dirty)}
      footer={(
        <>
          <Button onClick={() => choose('latest', onLoadLatest)} loading={running === 'latest'} disabled={locked}>Load the latest</Button>
          <Button variant="primary" onClick={() => choose('copy', onSaveCopy)} loading={running === 'copy'} disabled={locked} data-autofocus>Save mine as a copy</Button>
        </>
      )}
    >
      <ul className="space-y-2 text-sm text-ink-300">
        <li><strong className="font-medium text-ink-100">Save mine as a copy:</strong> makes a new draft with the version on this page. The other version stays as it is.</li>
        <li><strong className="font-medium text-ink-100">Load the latest:</strong> shows the other version here.{dirty && ' Your unsaved changes are dropped.'}</li>
      </ul>
      {uploading && <p className="mt-3 text-xs text-ink-400">Waiting for uploads to finish…</p>}
      {error && <p className="mt-3 text-sm text-rose-300" role="alert">{error}</p>}
    </Modal>
  );
}
