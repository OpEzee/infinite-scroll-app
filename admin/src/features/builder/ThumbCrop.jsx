import { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { coverCropBox, moveCoverCrop, normaliseCoverCrop, resizeCoverCrop, zoomCoverCrop } from '@shared/engine/coverCrop.js';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';

const CORNERS = [
  { id: 'nw', cls: 'left-0 top-0 cursor-nwse-resize' },
  { id: 'ne', cls: 'left-full top-0 cursor-nesw-resize' },
  { id: 'se', cls: 'left-full top-full cursor-nwse-resize' },
  { id: 'sw', cls: 'left-0 top-full cursor-nesw-resize' },
];
// Tall images are fitted to this height: most of the window, so the pop-up never scrolls.
const stageMaxH = () => Math.min(560, Math.round(window.innerHeight * 0.6));

/** The whole cover image with the 4:3 box on top: drag to move, corners to resize, wheel to zoom. */
function CropStage({ image, box, onLive, onCommit }) {
  const wrap = useRef(null);
  const stage = useRef(null);
  const [width, setWidth] = useState(0);
  const iw = image.width;
  const ih = image.height;
  const live = useRef(box);
  live.current = box;
  const cb = useRef(null);
  cb.current = { onLive, onCommit };
  const timer = useRef(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Wheel zoom needs a non-passive listener so the page does not scroll instead.
  useEffect(() => {
    const el = stage.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const next = zoomCoverCrop(live.current, Math.exp(-e.deltaY * 0.0015), iw, ih);
      live.current = next;
      cb.current.onLive(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => cb.current.onCommit(live.current), 250);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => { el.removeEventListener('wheel', onWheel); clearTimeout(timer.current); };
  }, [iw, ih, width]);

  const scale = width ? Math.min(width / iw, stageMaxH() / ih) : 0;
  const dispW = iw * scale;
  const dispH = ih * scale;

  const startDrag = (e, handle) => {
    if (e.button !== 0 || !scale) return;
    e.stopPropagation();
    e.preventDefault();
    stage.current?.focus({ preventScroll: true });
    const start = { x: e.clientX, y: e.clientY, box: live.current };
    let changed = null;
    const move = (ev) => {
      const dx = (ev.clientX - start.x) / dispW;
      const dy = (ev.clientY - start.y) / dispH;
      changed = handle === 'move' ? moveCoverCrop(start.box, dx, dy) : resizeCoverCrop(start.box, handle, dx, dy, iw, ih);
      cb.current.onLive(changed);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (changed) cb.current.onCommit(changed);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onKeyDown = (e) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    onCommit(moveCoverCrop(live.current, d[0], d[1]));
  };

  const pct = (v) => `${(v * 100).toFixed(3)}%`;
  return (
    <div ref={wrap} className="flex w-full justify-center">
      {scale > 0 && (
        <div
          ref={stage}
          tabIndex={0}
          role="application"
          aria-label="Crop the thumbnail: drag the box to move it, drag a corner to resize it, scroll to zoom, arrow keys to nudge"
          className="relative touch-none rounded-lg bg-ink-950 outline-none focus-visible:ring-2 focus-visible:ring-accent-400"
          style={{ width: dispW, height: dispH }}
          onKeyDown={onKeyDown}
        >
          {/* Picture and the darkened outside are clipped to the image; the box and its
              handles are not, so corner handles at the image edge stay whole and easy to grab. */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
            <img src={image.url} alt="" draggable={false} className="absolute inset-0 size-full select-none" />
            <div
              className="absolute shadow-[0_0_0_9999px_rgba(5,6,10,0.62)]"
              style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }}
            />
          </div>
          <div
            className="absolute cursor-move outline outline-2 outline-accent-400"
            style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }}
            onPointerDown={(e) => startDrag(e, 'move')}
          >
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }, (_, k) => <div key={k} className="border border-white/20" />)}
            </div>
            {CORNERS.map((c) => (
              <span
                key={c.id}
                data-handle={c.id}
                className={`absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-accent-500 bg-white shadow ${c.cls}`}
                onPointerDown={(e) => startDrag(e, c.id)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Crop thumbnail pop-up (builder step 1): the whole cover with a frame locked to the story
 * card's shape (4:3). Nothing is saved while dragging; Save stores coverImage.crop, Cancel and
 * Close leave the story as it was. Reset puts the frame back in the centre.
 */
export default function ThumbCrop({ open, cover, onSave, onClose }) {
  const iw = cover?.width;
  const ih = cover?.height;
  // The frame being edited: null = centred (no saved crop). Starts from the saved crop.
  const [draft, setDraft] = useState(null);
  const [live, setLive] = useState(null);
  // Re-read the saved crop each time the pop-up opens or the cover changes, not on every save.
  useEffect(() => {
    if (open) { setDraft(cover?.crop || null); setLive(null); }
  }, [open, cover?.imageId]);

  if (!cover || !(iw > 0 && ih > 0)) return null;
  const box = live || coverCropBox(draft, iw, ih);

  const commit = (b) => { setLive(null); setDraft(b); };
  const reset = () => { setLive(null); setDraft(null); };
  const save = () => onSave(draft ? normaliseCoverCrop(draft, iw, ih) : null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Crop thumbnail"
      description="The frame is the same shape as the story card."
      footer={(
        <>
          <Button variant="ghost" icon={RotateCcw} onClick={reset} disabled={!draft} className="mr-auto">Reset</Button>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon={Check} onClick={save}>Save</Button>
        </>
      )}
    >
      <CropStage image={cover} box={box} onLive={setLive} onCommit={commit} />
    </Modal>
  );
}
