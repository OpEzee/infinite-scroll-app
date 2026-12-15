import { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { coverCropBox, moveCoverCrop, normaliseCoverCrop, resizeCoverCrop, zoomCoverCrop } from '@shared/engine/coverCrop.js';
import { CoverImage } from '@shared/react/CoverImage.jsx';
import { Button } from '../../components/ui/Button.jsx';

const CORNERS = [
  { id: 'nw', cls: 'left-0 top-0 cursor-nwse-resize' },
  { id: 'ne', cls: 'left-full top-0 cursor-nesw-resize' },
  { id: 'se', cls: 'left-full top-full cursor-nwse-resize' },
  { id: 'sw', cls: 'left-0 top-full cursor-nesw-resize' },
];
const STAGE_MAX_H = 380; // px: tall images are fitted to this height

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

  const scale = width ? Math.min(width / iw, STAGE_MAX_H / ih) : 0;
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

/** The public story card, as readers will see it with this crop. */
function CardPreview({ image, story }) {
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-ink-800 ring-1 ring-white/5">
      <CoverImage image={image} loading="eager" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
      {story.category && (
        <span className="absolute top-3 left-3 rounded-full bg-black/45 px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-white/90 uppercase">{story.category}</span>
      )}
      <div className="absolute inset-x-0 bottom-0 p-4">
        <p className="text-lg leading-tight font-medium text-white">{story.title || 'Story title'}</p>
        {story.description && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/70">{story.description}</p>}
        <p className="mt-2 text-[11px] font-medium text-white/60">{story.scenes.length} scene{story.scenes.length === 1 ? '' : 's'}</p>
      </div>
    </div>
  );
}

/**
 * Thumbnail crop panel for the cover (builder step 1). The box is locked to the public card's
 * 4:3 shape. Changes are saved on the story as coverImage.crop when a drag ends.
 */
export default function ThumbCrop({ story, update, onDone }) {
  const cover = story.coverImage;
  const iw = cover?.width;
  const ih = cover?.height;
  const saved = coverCropBox(cover?.crop || null, iw, ih);
  const [live, setLive] = useState(null);
  const box = live || saved;

  if (!cover || !(iw > 0 && ih > 0)) return null;

  const commit = (b) => {
    setLive(null);
    const crop = normaliseCoverCrop(b, iw, ih);
    update((d) => { if (d.coverImage) d.coverImage.crop = crop; });
  };
  const reset = () => {
    setLive(null);
    update((d) => { if (d.coverImage) delete d.coverImage.crop; });
  };

  return (
    <div className="anim-pop mt-4 rounded-xl border border-ink-700 bg-ink-900 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-ink-100">Thumbnail crop</p>
          <p className="text-xs text-ink-400">The part of the cover shown on story cards. The box keeps the card's 4:3 shape.</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" icon={RotateCcw} onClick={reset} disabled={!cover.crop}>Reset</Button>
          <Button size="sm" variant="primary" icon={Check} onClick={onDone}>Done</Button>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-start">
        <div>
          <CropStage image={cover} box={box} onLive={setLive} onCommit={commit} />
          <p className="mt-2 text-xs text-ink-400">Drag the box to move it, drag a corner to resize it, scroll to zoom, arrow keys to nudge.</p>
        </div>
        <div>
          <CardPreview image={{ ...cover, crop: box }} story={story} />
          <p className="mt-2 text-xs text-ink-400">Card preview. The title and description sit over the bottom of the card, so keep the main subject higher up.</p>
        </div>
      </div>
    </div>
  );
}
