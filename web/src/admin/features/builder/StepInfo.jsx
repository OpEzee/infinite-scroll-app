import { useCallback, useEffect, useRef, useState } from 'react';
import { Crop, ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { CoverImage } from '@ui/CoverImage.jsx';
import { IMAGE_CREDIT_MAX, collectImageIds, createScene, imageCreditFor, imageRef } from '@rules/defaults.js';
import { ABOUT_AUTHOR_MAX, BIBLIOGRAPHY_MAX } from '@rules/constants.js';
import { Field, Input, RequiredMark, Select, Textarea } from '../../components/ui/Fields.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/Modal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { uploadsApi, errorMessage } from '../../lib/api.js';
import ImageUploader from './ImageUploader.jsx';
import ThumbCrop from './ThumbCrop.jsx';
import { ItalicTextarea } from './ItalicWords.jsx';
import { ACCEPT, checkFile, useUploadQueue } from './useUploadQueue.js';
import { useAuth } from '../../context/AuthContext.jsx';

/** Delete an uploaded file only when nothing in the local story uses it anymore.
 *  The server additionally refuses if any saved story still references it. */
function releaseImage(imageId, storyAfter) {
  if (!imageId || collectImageIds(storyAfter).includes(imageId)) return;
  uploadsApi.remove(imageId).catch(() => {});
}

function CoverPicker({ story, update, onBusyChange }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [progress, setProgress] = useState(null);
  const uploading = progress !== null;
  useEffect(() => { onBusyChange(uploading); }, [uploading, onBusyChange]);
  const [picking, setPicking] = useState(false);
  // Crop thumbnail pop-up: opens by itself after a new cover is chosen, starting at the centre.
  const [cropping, setCropping] = useState(false);
  const cover = story.coverImage;
  const canCrop = cover?.width > 0 && cover?.height > 0;
  const closeCrop = useCallback(() => setCropping(false), []); // stable, so the pop-up keeps focus

  const upload = async (file) => {
    const err = checkFile(file);
    if (err) return toast.error(err);
    setProgress(0);
    try {
      const img = await uploadsApi.upload(file, setProgress, undefined, { storyId: story.id });
      const old = story.coverImage?.imageId;
      update((d) => { d.coverImage = imageRef(img); });
      releaseImage(old, { ...story, coverImage: imageRef(img) });
      setCropping(true);
    } catch (e) {
      toast.error(errorMessage(e, 'Cover upload failed.'));
    } finally {
      setProgress(null);
    }
  };

  const clear = () => {
    const old = cover?.imageId;
    update((d) => { d.coverImage = null; });
    releaseImage(old, { ...story, coverImage: null });
    setCropping(false);
  };

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-xl border border-ink-700 bg-ink-900 sm:w-56">
          {cover ? (
            <CoverImage image={cover} alt="Cover" loading="eager" />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-2 text-ink-500">
              <ImageIcon className="size-7" />
              <span className="px-2 text-center text-xs">No cover yet</span>
            </div>
          )}
          {progress !== null && (
            <div className="absolute inset-0 grid place-items-center bg-black/70 text-xs text-white">
              <div className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />{progress}%</div>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2 sm:flex-col sm:items-start">
          <Button size="sm" icon={Upload} onClick={() => fileRef.current?.click()} disabled={progress !== null}>Upload cover</Button>
          <Button size="sm" icon={ImageIcon} onClick={() => setPicking((p) => !p)} disabled={!story.scenes.length}>Pick from images</Button>
          {cover && canCrop && (
            <Button size="sm" icon={Crop} onClick={() => setCropping(true)}>Crop thumbnail</Button>
          )}
          {cover && <Button size="sm" variant="danger-ghost" icon={Trash2} onClick={clear}>Remove</Button>}
          {!cover && story.scenes.length > 0 && <p className="text-xs text-ink-400">Add a cover image to crop the thumbnail.</p>}
        </div>
      </div>
      <ThumbCrop
        open={cropping && canCrop}
        cover={cover}
        onClose={closeCrop}
        onSave={(crop) => {
          update((d) => {
            if (!d.coverImage) return;
            if (crop) d.coverImage.crop = crop;
            else delete d.coverImage.crop;
          });
          setCropping(false);
        }}
      />
      {picking && (
        <div className="anim-pop mt-3 grid grid-cols-4 gap-2 rounded-xl border border-ink-700 bg-ink-900 p-3 sm:grid-cols-6">
          {story.scenes.map((s, i) => (
            <button
              key={s.sceneId}
              type="button"
              onClick={() => {
                const old = cover?.imageId;
                const ref = { imageId: s.imageId, url: s.imageUrl, thumbUrl: s.thumbUrl, width: s.imageWidth, height: s.imageHeight, ...(s.imageCredit ? { credit: s.imageCredit } : {}) };
                update((d) => { d.coverImage = ref; });
                releaseImage(old, { ...story, coverImage: ref });
                setPicking(false);
                setCropping(true);
              }}
              className="aspect-[4/3] overflow-hidden rounded-lg ring-accent-400 hover:ring-2"
              aria-label={`Use scene ${i + 1} image as cover`}
            >
              <img src={s.thumbUrl} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {cover && (
        <Field label="Cover image credit" htmlFor="cover-credit" className="mt-4" hint="Viewers see it when they hover the (i) icon at the bottom right of the cover. Leave empty for no icon.">
          <ItalicTextarea
            id="cover-credit"
            rows={2}
            maxLength={IMAGE_CREDIT_MAX}
            value={cover.credit ?? imageCreditFor(story, cover.imageId)}
            placeholder="e.g. A ruler presents a document to visiting nobles; Mughal; c. 1700–1720. The Cleveland Museum of Art, Ohio"
            onChange={(v) => update((d) => { d.coverImage.credit = v; })}
          />
        </Field>
      )}
      <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { if (e.target.files?.[0]) upload(e.target.files[0]); e.target.value = ''; }} />
    </div>
  );
}

/** The Status list. A story that exists changes on the server at once; taking a live one off the website asks first. */
function StatusSelect({ story, onChange, locked }) {
  const [asking, setAsking] = useState(null); // the choice that waits for a yes
  const [changing, setChanging] = useState(null); // the choice being sent
  const live = story.isPublished && story.status === 'active';
  const closeAsk = useCallback(() => setAsking(null), []); // stable, so the dialog keeps focus

  const change = async (status) => {
    setAsking(null);
    setChanging(status);
    await onChange(status);
    setChanging(null);
  };

  return (
    <Field
      label="Status"
      htmlFor="status"
      hint={changing ? 'Changing the status…' : story.isPublished ? 'Active = visible to viewers.' : 'Publish to make it Active.'}
    >
      <Select
        id="status"
        value={changing || story.status}
        disabled={locked}
        onChange={(v) => (live && v !== 'active' ? setAsking(v) : change(v))}
        options={[
          { value: 'draft', label: 'Draft' },
          { value: 'active', label: story.isPublished ? 'Active' : 'Active (publish first)', disabled: !story.isPublished },
          { value: 'inactive', label: 'Inactive' },
        ]}
      />
      <ConfirmDialog
        open={!!asking}
        title={asking === 'draft' ? 'Set this story to Draft?' : 'Set this story to Inactive?'}
        description={`This takes the story off the website. ${asking === 'draft'
          ? 'Draft removes the published copy, so the story must be published again.'
          : 'Inactive hides it until you set it to Active again.'}`}
        confirmLabel={asking === 'draft' ? 'Set to Draft' : 'Set to Inactive'}
        onConfirm={() => change(asking)}
        onClose={closeAsk}
      />
    </Field>
  );
}

export default function StepInfo({ story, update, onStatus, statusLocked, errors: rawErrors, onBusyChange }) {
  const toast = useToast();
  const { admin } = useAuth();
  // A new story starts with the creator's name (the server uses it too if left untouched).
  const authorValue = story.author ?? (story.id ? '' : admin?.name || '');
  // Errors from the last Continue attempt, hidden as soon as the field becomes valid.
  const errors = {
    title: story.title.trim() ? undefined : rawErrors.title,
    scenes: story.scenes.length ? undefined : rawErrors.scenes,
  };
  const [replacing, setReplacing] = useState({});
  const [toRemove, setToRemove] = useState(null);

  // Uploads can finish out of order; keep scenes in the order the files were chosen.
  const seqByScene = useRef(new Map());
  const queue = useUploadQueue((img, item) => {
    const scene = createScene(img, 0);
    seqByScene.current.set(scene.sceneId, item.seq);
    update((d) => {
      const at = d.scenes.findIndex((s) => (seqByScene.current.get(s.sceneId) ?? -1) > item.seq);
      // Insert a copy: immer freezes inserted objects, and StrictMode may run this recipe twice.
      d.scenes.splice(at < 0 ? d.scenes.length : at, 0, { ...scene });
      d.scenes.forEach((s, i) => { s.order = i; });
    });
  }, { storyId: story.id });
  const [coverBusy, setCoverBusy] = useState(false);
  const busy = queue.busy || coverBusy || Object.keys(replacing).length > 0;
  useEffect(() => {
    onBusyChange?.(busy);
    return () => onBusyChange?.(false); // leaving the step unlocks the page's buttons
  }, [busy, onBusyChange]);

  const addFiles = (files) => {
    const rejected = queue.add(files);
    rejected.forEach((m) => toast.error(m));
  };

  const reorder = (ids) => update((d) => {
    d.scenes = ids.map((id, i) => ({ ...d.scenes.find((s) => s.sceneId === id), order: i }));
  });

  const remove = () => {
    const scene = toRemove;
    setToRemove(null);
    const after = { ...story, scenes: story.scenes.filter((s) => s.sceneId !== scene.sceneId) };
    update((d) => {
      d.scenes = d.scenes.filter((s) => s.sceneId !== scene.sceneId).map((s, i) => ({ ...s, order: i }));
      if (d.intro?.imageId === scene.imageId && !d.scenes.some((s) => s.imageId === scene.imageId)) {
        Object.assign(d.intro, { imageId: null, imageUrl: null, thumbUrl: null, imageWidth: null, imageHeight: null });
      }
    });
    releaseImage(scene.imageId, after);
  };

  const replace = async (scene, file) => {
    const err = checkFile(file);
    if (err) return toast.error(err);
    setReplacing((r) => ({ ...r, [scene.sceneId]: { progress: 0 } }));
    try {
      const img = await uploadsApi.upload(file, (p) => setReplacing((r) => ({ ...r, [scene.sceneId]: { progress: p } })), undefined, { storyId: story.id });
      update((d) => {
        const s = d.scenes.find((x) => x.sceneId === scene.sceneId);
        if (!s) return;
        // Focal points are normalized, so existing animation steps stay valid.
        Object.assign(s, { imageId: img.id, imageUrl: img.url, thumbUrl: img.thumbUrl, imageWidth: img.width, imageHeight: img.height });
      });
      toast.success(`Scene image replaced. Animation steps were kept.`);
    } catch (e) {
      toast.error(errorMessage(e, 'Replace failed.'));
    } finally {
      setReplacing((r) => {
        const { [scene.sceneId]: _, ...rest } = r;
        return rest;
      });
    }
  };

  return (
    // Wide screens: details + cover on the left, a large image area on the right,
    // so everything fits on one screen. Narrower screens stack the cards.
    <div className="mx-auto max-w-[1760px] px-4 py-3 sm:px-6">
      <div className="grid gap-5 xl:grid-cols-[minmax(380px,460px)_1fr] xl:items-start">
        <section className="card space-y-3 p-5">
            <div className="space-y-3 border-b border-ink-800 pb-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[15px] font-semibold text-white">Cover image<RequiredMark /></h2>
                <p className="text-xs text-ink-400">The large image on the story card</p>
              </div>
              <CoverPicker story={story} update={update} onBusyChange={setCoverBusy} />
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-white">Story details</h2>
              <p className="text-xs text-ink-400">Shown on the story card</p>
            </div>
            <Field label="Story title" required htmlFor="title" error={errors.title}>
              <Input id="title" aria-required="true" value={story.title} maxLength={160} error={errors.title} placeholder="e.g. The Last Lighthouse" onChange={(e) => update((d) => { d.title = e.target.value; })} autoFocus={!story.id} />
            </Field>
            <Field label="Description" htmlFor="desc" hint={`${story.description?.length || 0}/2000`}>
              <Textarea id="desc" value={story.description} maxLength={2000} rows={2} placeholder="A short summary shown under the title." onChange={(e) => update((d) => { d.description = e.target.value; })} />
            </Field>
            <Field
              label="Author"
              htmlFor="author"
              hint="Shown on the cover as “By …”. Leave empty for no byline."
              right={admin?.name && authorValue !== admin.name ? (
                <button type="button" className="text-xs text-accent-300 hover:underline" onClick={() => update((d) => { d.author = admin.name; })}>Use my name</button>
              ) : null}
            >
              <Input id="author" value={authorValue} maxLength={120} placeholder="e.g. Aniruddha Sen Gupta" onChange={(e) => update((d) => { d.author = e.target.value; })} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category" htmlFor="cat" hint="Optional. Used for filters.">
                <Input id="cat" value={story.category || ''} maxLength={60} placeholder="e.g. Travel" onChange={(e) => update((d) => { d.category = e.target.value; })} />
              </Field>
              <StatusSelect story={story} onChange={onStatus} locked={statusLocked} />
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-ink-700/70 pt-5">
              <h2 className="text-[15px] font-semibold text-white">After the story</h2>
              <p className="text-xs text-ink-400">Sections that open on click, below the story</p>
            </div>
            <Field
              label="About the author"
              htmlFor="about-author"
              hint={`Leave empty to hide. A blank line starts a new paragraph. ${story.aboutAuthor?.length || 0}/${ABOUT_AUTHOR_MAX}`}
            >
              <ItalicTextarea
                id="about-author"
                value={story.aboutAuthor || ''}
                maxLength={ABOUT_AUTHOR_MAX}
                rows={5}
                placeholder="e.g. Rachel Parikh is a specialist in Indian and Islamic painting…"
                onChange={(v) => update((d) => { d.aboutAuthor = v; })}
              />
            </Field>
            <Field
              label="Bibliography"
              htmlFor="bibliography"
              hint={`Leave empty to hide. One source per line; select a title and press Italic. ${story.bibliography?.length || 0}/${BIBLIOGRAPHY_MAX}`}
            >
              <ItalicTextarea
                id="bibliography"
                value={story.bibliography || ''}
                maxLength={BIBLIOGRAPHY_MAX}
                rows={6}
                placeholder={'e.g. Abu’l Fazl. *The Akbarnama*. 3 vols. Translated by Henry Beveridge. Royal Asiatic Society, 2010.'}
                onChange={(v) => update((d) => { d.bibliography = v; })}
              />
            </Field>

        </section>

        <section className="card flex flex-col p-5">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-[15px] font-semibold text-white">Story images<RequiredMark /></h2>
              <p className="mt-1 text-sm text-ink-400">Each image is one scene. Drag tiles to change the order scenes play in.</p>
            </div>
            <span className="shrink-0 text-sm text-ink-400 tabular-nums">{story.scenes.length} scene{story.scenes.length === 1 ? '' : 's'}</span>
          </div>
          <ImageUploader
            scenes={story.scenes}
            queue={queue}
            onAddFiles={addFiles}
            onReorder={reorder}
            onRemove={setToRemove}
            onReplace={replace}
            replacing={replacing}
            error={errors.scenes}
          />
        </section>
      </div>

      <ConfirmDialog
        open={!!toRemove}
        title="Remove this image?"
        description="Its scene and all of the scene's animation steps and text will be removed."
        confirmLabel="Remove image"
        onConfirm={remove}
        onClose={() => setToRemove(null)}
      />
    </div>
  );
}
