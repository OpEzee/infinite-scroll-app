import { RotateCw } from 'lucide-react';
import { cx } from '../../lib/utils.js';

/** Small ring on the clicked image or scene card while its picture loads. */
export function PictureRing({ className }) {
  return <span className={cx('anim-fade block size-4 animate-spin rounded-full border-2 border-accent-300/30 border-t-accent-300', className)} aria-hidden="true" />;
}

/**
 * On top of a canvas (its parent is `relative`): the moving line while the picture loads, or a
 * short note when it could not be loaded. `picture` comes from `usePicture`.
 */
export function PictureStatus({ picture }) {
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-0.5 overflow-hidden" role="status">
        {picture.waiting && <><span className="sr-only">Loading picture…</span><span className="picture-line" /></>}
      </div>
      {picture.failed && (
        <div role="alert" className="anim-fade absolute bottom-1.5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-ink-800 px-3 py-1.5 text-xs whitespace-nowrap text-ink-200 shadow-pop ring-1 ring-ink-600">
          The full picture could not be loaded.
          <button type="button" onClick={picture.retry} className="flex items-center gap-1.5 font-medium text-accent-300 hover:text-white"><RotateCw className="size-3" />Try again</button>
        </div>
      )}
    </>
  );
}
