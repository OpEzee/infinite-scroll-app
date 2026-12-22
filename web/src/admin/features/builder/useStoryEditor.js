import { useCallback, useEffect, useRef, useState } from 'react';
import { produce } from 'immer';
import { createEmptyStory, createIntro, relinkImages } from '@rules/defaults.js';
import { storiesApi, errorMessage, storyChanged } from '../../lib/api.js';
import { missingPictures } from '../../lib/missingPictures.js';
import { followPictures } from '../../lib/pictures.js';
import { loadPrefs } from '../../lib/utils.js';

// What a save sends. Not the status: a page opened before someone else published would send the
// old one back and take the story off the website. `changeStatus` changes it.
const CONTENT_KEYS = ['title', 'description', 'author', 'aboutAuthor', 'bibliography', 'category', 'coverImage', 'intro', 'scenes'];
const META_KEYS = ['id', 'isPublished', 'publishedAt', 'hasUnpublishedChanges', 'createdAt', 'updatedAt', 'sceneCount'];

export const contentOf = (story) => Object.fromEntries(CONTENT_KEYS.map((k) => [k, story[k]]));

/**
 * Owns the story being edited: immutable updates (immer), dirty tracking,
 * a serialized queue (saves, publishing and status changes never overlap) and autosave.
 *
 * Every save and publish sends the version its content is based on. If someone else saved
 * meanwhile the server refuses it: `conflict` says who, and nothing is saved or published
 * until `saveCopy` or `loadLatest` settles it. The edits stay on the page.
 */
export function useStoryEditor(id) {
  const [story, setStory] = useState(() => (id ? null : createEmptyStory()));
  const [loadError, setLoadError] = useState('');
  const [saveState, setSaveState] = useState({ saving: false, error: '', lastSavedAt: null });
  const [version, setVersion] = useState(0);
  const savedVersion = useRef(0);
  const queue = useRef(Promise.resolve());
  const storyRef = useRef(story);
  storyRef.current = story;
  const versionRef = useRef(version);
  versionRef.current = version;
  const prefs = useRef(loadPrefs());
  const [conflict, setConflict] = useState(null); // { action: 'save' | 'publish', savedByName, savedByYou, savedAt }
  const refusal = useRef(null); // the error behind `conflict`; waiting requests fail with it
  // The version this page's content is based on. Only from an answer whose content the page
  // takes over too: a load, or its own save. Never from a status change, a publish or a
  // refusal: those can hold the number of a version the page has not shown.
  const baseVersion = useRef(undefined);

  /** Shows `s`, as the server has it. Nothing is unsaved after this. */
  const adopt = (s) => {
    setStory({ ...s, intro: s.intro || createIntro(), scenes: s.scenes || [] });
    baseVersion.current = s.contentVersion;
    savedVersion.current = versionRef.current;
  };

  const load = useCallback(() => {
    if (!id) return;
    setLoadError('');
    storiesApi
      .get(id)
      .then(adopt)
      .catch((e) => setLoadError(errorMessage(e)));
  }, [id]);
  useEffect(load, [load]);

  /** Apply an immer recipe to the story and mark it dirty. */
  const update = useCallback((recipe) => {
    if (!storyRef.current) return; // e.g. an upload that ends while another story is loading
    // Recipes only mutate the draft; ignore any return value (e.g. from `list.push`).
    setStory((prev) => produce(prev, (draft) => { recipe(draft); }));
    setVersion((v) => v + 1);
  }, []);

  const dirty = version !== savedVersion.current;

  // The server files images into the story's folder on save; follow the new links
  // (without marking the story as changed). Also used for status changes, so not `contentVersion`.
  const mergeMeta = (saved) => {
    followPictures(saved.imageChanges);
    setStory((prev) => {
      const next = produce(prev, (d) => {
        META_KEYS.forEach((k) => { d[k] = saved[k]; });
        d.status = saved.status;
        d.imageSizes = saved.imageSizes; // the links to each size move with the images
      });
      return relinkImages(next, saved.imageChanges);
    });
  };

  /** Runs a request once the ones before it are done. */
  const enqueue = (run) => {
    const p = queue.current.then(run, run);
    queue.current = p.catch(() => {});
    return p;
  };

  /** Runs a save or publish, unless an earlier one was refused; remembers the refusal. */
  const guarded = async (action, request) => {
    if (refusal.current) throw refusal.current;
    try {
      return await request();
    } catch (e) {
      const changed = storyChanged(e);
      if (changed) {
        refusal.current = e;
        setConflict({ ...changed, action });
      }
      throw e;
    }
  };

  const settle = () => {
    refusal.current = null;
    setConflict(null);
    setSaveState({ saving: false, error: '', lastSavedAt: null });
  };

  /** Saves the current content. Resolves to the saved story (or throws). */
  const save = useCallback(() => {
    const run = async () => {
      const current = storyRef.current;
      if (!current?.id) throw new Error('Story has not been created yet.');
      const v = versionRef.current;
      setSaveState((s) => ({ ...s, saving: true, error: '' }));
      try {
        const saved = await guarded('save', () => storiesApi.update(current.id, { ...contentOf(current), contentVersion: baseVersion.current }));
        baseVersion.current = saved.contentVersion;
        if (savedVersion.current < v) savedVersion.current = v;
        mergeMeta(saved);
        setSaveState({ saving: false, error: '', lastSavedAt: new Date() });
        return saved;
      } catch (e) {
        setSaveState((s) => ({ ...s, saving: false, error: errorMessage(e) }));
        throw e;
      }
    };
    return enqueue(run);
  }, []);

  /**
   * Changes the status on the server at once (or throws). Edits that are not saved yet stay
   * unsaved. A new story keeps its choice for the first save.
   */
  const changeStatus = useCallback(async (status) => {
    if (!storyRef.current.id) {
      update((d) => { d.status = status; });
      return;
    }
    await enqueue(async () => mergeMeta(await storiesApi.setStatus(storyRef.current.id, status)));
  }, [update]);

  /** Publishes the saved story, if it is still the version this page shows (or throws). */
  const publish = useCallback(() => enqueue(async () => {
    const { status, publishedAt } = await guarded('publish', () => storiesApi.publish(storyRef.current.id, baseVersion.current));
    setStory((prev) => ({ ...prev, status, publishedAt, isPublished: true, hasUnpublishedChanges: false }));
  }), []);

  /**
   * After a refused save: makes a new draft with this page's version. Resolves to its id, its
   * title and the names of the pictures it lacks; `leave` then lets the page open it.
   */
  const saveCopy = useCallback(() => enqueue(async () => {
    const mine = contentOf(storyRef.current);
    const copy = await storiesApi.create({
      ...mine,
      title: `${mine.title} (Copy)`.slice(0, 160),
      // Left out, the server would fill in its defaults for a new story.
      author: mine.author ?? '',
      aboutAuthor: mine.aboutAuthor ?? '',
      bibliography: mine.bibliography ?? '',
      status: 'draft',
    });
    const missing = await missingPictures(mine, copy.imageChanges);
    savedVersion.current = versionRef.current; // the edits are safe in the copy
    return { id: copy.id, title: copy.title, missing };
  }), []);

  /** Lets go of this story, so that the page can open another one. */
  const leave = useCallback(() => {
    settle();
    setStory(null);
  }, []);

  /** After a refused save: drops the unsaved edits and shows the saved version. */
  const loadLatest = useCallback(() => enqueue(async () => {
    adopt(await storiesApi.get(storyRef.current.id));
    settle();
  }), []);

  /** First save of a new story (POST). */
  const create = useCallback(async () => {
    setSaveState((s) => ({ ...s, saving: true, error: '' }));
    try {
      const created = await storiesApi.create({ ...contentOf(storyRef.current), status: storyRef.current.status });
      savedVersion.current = versionRef.current;
      baseVersion.current = created.contentVersion;
      const { imageChanges, ...meta } = created;
      followPictures(imageChanges);
      setStory((prev) => relinkImages({ ...prev, ...meta, scenes: prev.scenes, intro: prev.intro, coverImage: prev.coverImage }, imageChanges));
      setSaveState({ saving: false, error: '', lastSavedAt: new Date() });
      return created;
    } catch (e) {
      setSaveState((s) => ({ ...s, saving: false, error: errorMessage(e) }));
      throw e;
    }
  }, []);

  // Debounced autosave. Stopped while a refused save waits for a choice.
  useEffect(() => {
    if (!dirty || conflict || !story?.id || !prefs.current.autosave || !story.title?.trim()) return undefined;
    const t = setTimeout(() => save().catch(() => {}), prefs.current.autosaveDelay * 1000);
    return () => clearTimeout(t);
  }, [version, dirty, conflict, story?.id, story?.title, save]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  return { story, update, save, changeStatus, publish, create, dirty, saveState, conflict, saveCopy, leave, loadLatest, loadError, reload: load };
}
