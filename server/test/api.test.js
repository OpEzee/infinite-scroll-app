import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import sharp from 'sharp';

process.env.JWT_SECRET = 'test-secret-that-is-definitely-longer-than-32-chars';
process.env.NODE_ENV = 'test';
process.env.IMAGE_STORAGE = 'gridfs'; // never touch a real S3 bucket from tests
process.env.S3_ROOT_FOLDER = 'test-app';
// A throw-away database on the local MongoDB, dropped when the suite ends.
const DB_NAME = `story_platform_test_${process.pid}`;
const mongoose = (await import('mongoose')).default;
const { connectDb, disconnectDb } = await import('../src/config/db.js');
const MONGO = (process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017').replace(/\/$/, '');
await connectDb(`${MONGO}/${DB_NAME}`);
const storedFiles = () => mongoose.connection.db.collection('images.files').countDocuments();
const storedFontFiles = () => mongoose.connection.db.collection('fonts.files').countDocuments();
const { createApp } = await import('../src/app.js');
const { createAdmin } = await import('../src/services/adminService.js');
const { Image, PublishedStory, Story } = await import('../src/models/index.js');
const { createScene, createTextElement, imageRef } = await import('../../shared/rules/defaults.js');

let server;
let base;
let token;
let editorToken;

const api = async (method, path, { body, auth = token, form } = {}) => {
  const headers = {};
  if (auth) headers.Authorization = `Bearer ${auth}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

const pngBuffer = (w, h) => sharp({ create: { width: w, height: h, channels: 3, background: '#3355aa' } }).png().toBuffer();

async function upload(buffer, name = 'photo.png', type = 'image/png') {
  const form = new FormData();
  form.append('images', new Blob([buffer], { type }), name);
  return api('POST', '/api/uploads/images', { form });
}

before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  await createAdmin({ name: 'Ada', email: 'Ada@Example.com', password: 'correct-horse', role: 'admin' });
  await createAdmin({ name: 'Ed', email: 'ed@example.com', password: 'editor-pass', role: 'editor' });
});
after(async () => {
  server.close();
  await mongoose.connection.db.dropDatabase();
  await disconnectDb();
});

test('health check', async () => {
  const r = await api('GET', '/api/health', { auth: null });
  assert.equal(r.status, 200);
});

test('login validates input and credentials', async () => {
  assert.equal((await api('POST', '/api/auth/login', { auth: null, body: { email: 'nope', password: '' } })).status, 400);
  assert.equal((await api('POST', '/api/auth/login', { auth: null, body: { email: 'ada@example.com', password: 'wrong' } })).status, 401);
  const ok = await api('POST', '/api/auth/login', { auth: null, body: { email: 'ADA@example.com', password: 'correct-horse', remember: true } });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  assert.equal(ok.body.admin.passwordHash, undefined);
  token = ok.body.token;
  editorToken = (await api('POST', '/api/auth/login', { auth: null, body: { email: 'ed@example.com', password: 'editor-pass' } })).body.token;
});

test('protected routes require a valid token', async () => {
  assert.equal((await api('GET', '/api/stories', { auth: null })).status, 401);
  assert.equal((await api('GET', '/api/stories', { auth: 'garbage' })).status, 401);
  const me = await api('GET', '/api/auth/me');
  assert.equal(me.body.admin.email, 'ada@example.com');
});

let img;
test('image upload: resized, re-encoded, stored with thumbnail', async () => {
  const r = await upload(await pngBuffer(5000, 2500));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  [img] = r.body.images;
  assert.equal(img.width, 3840);
  assert.equal(img.height, 1920);
  assert.match(img.url, /^\/uploads\/test-app\/pending-uploads\/photo-[A-Za-z0-9]{20}-full\.webp$/, 'not filed into a story yet');
  // full + thumb + 960 / 1920 / 5120 sizes + the original as uploaded
  assert.equal(await storedFiles(), 6);
  const stored = await mongoose.connection.db.collection('images').findOne({ _id: img.id });
  assert.deepEqual(stored.variants.map((v) => [v.box, v.w, v.h]), [[960, 960, 480], [1920, 1920, 960], [5120, 5000, 2500]]);
  assert.match(stored.originalPath, /^test-app-originals\/pending-uploads\/photo-.+-original\.png$/, 'original kept, outside the public folders');
  const file = await fetch(base + img.url);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'image/webp');
  assert.equal((await fetch(base + '/uploads/story-images/nope/full.webp')).status, 404);
});

test('image upload rejects spoofed and disallowed files', async () => {
  assert.equal((await upload(Buffer.from('not an image'), 'evil.png')).status, 400);
  assert.equal((await upload(Buffer.from('GIF89a'), 'a.gif', 'image/gif')).status, 400);
});

let storyId;
test('story create, list, search and status rules', async () => {
  const scene = createScene(img);
  scene.animationSteps[1].zoomLevel = 2.5;
  scene.animationSteps[1].textElements = [createTextElement({ content: 'Hello' })];

  assert.equal((await api('POST', '/api/stories', { body: { title: 'X', status: 'active' } })).status, 409);
  assert.equal((await api('POST', '/api/stories', { body: { title: '' } })).status, 400);

  const r = await api('POST', '/api/stories', { body: { title: 'The Lighthouse', description: 'Storm night', scenes: [scene] } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  storyId = r.body.story.id;
  assert.equal(r.body.story.author, 'Ada', 'a new story is by the admin who created it');
  assert.match(r.body.story.aboutAuthor, /^Rachel Parikh is a specialist/, 'new stories start with the default About the author');
  assert.equal(r.body.story.bibliography.split('\n').length, 6, 'and the default bibliography');
  assert.equal(r.body.story.sceneCount, 1);
  assert.deepEqual(r.body.story.imageIds, [img.id]);
  // Saving files the upload into the story's own folder (same image id, new link).
  const folder = r.body.story.folder;
  assert.equal(folder, `the-lighthouse-${storyId.slice(0, 6).toLowerCase()}`);
  const moved = r.body.story.imageChanges[img.id];
  assert.equal(moved.imageId, img.id);
  assert.equal(moved.url, `/uploads/test-app/stories/${folder}/photo-${img.id}-full.webp`);
  assert.equal(r.body.story.scenes[0].imageUrl, moved.url);
  assert.equal((await fetch(base + moved.url)).status, 200);
  assert.equal((await fetch(base + img.url)).status, 404, 'old file removed');
  assert.equal(await storedFiles(), 6, "all six files moved, none left behind");
  img = { ...img, url: moved.url, thumbUrl: moved.thumbUrl };

  // A stale link sent back by the editor is corrected on save.
  const stale = await api('PUT', `/api/stories/${storyId}`, { body: { scenes: [{ ...r.body.story.scenes[0], imageUrl: '/uploads/old/link.webp' }] } });
  assert.equal(stale.body.story.scenes[0].imageUrl, moved.url);

  // An upload for an existing story goes straight into its folder.
  const form = new FormData();
  form.append('storyId', storyId);
  form.append('images', new Blob([await pngBuffer(40, 30)], { type: 'image/png' }), 'Second Shot.png');
  const direct = await api('POST', '/api/uploads/images', { form });
  assert.equal(direct.status, 201, JSON.stringify(direct.body));
  assert.ok(direct.body.images[0].url.startsWith(`/uploads/test-app/stories/${folder}/second-shot-`));
  assert.equal((await api('DELETE', `/api/uploads/${direct.body.images[0].id}`)).status, 204);

  await api('POST', '/api/stories', { body: { title: 'Empty one' } });
  const list = await api('GET', '/api/stories?search=light&status=draft');
  assert.equal(list.body.items.length, 1);
  assert.equal(list.body.items[0].scenes, undefined, 'list returns summaries only');
  assert.equal(list.body.counts.all, 2);

  const activate = await api('PATCH', `/api/stories/${storyId}/status`, { body: { status: 'active' } });
  assert.equal(activate.status, 409);
});

test('publish validates, snapshots, and the public site only sees published+active', async () => {
  const empty = (await api('GET', '/api/stories?search=empty')).body.items[0];
  const bad = await api('POST', `/api/stories/${empty.id}/publish`);
  assert.equal(bad.status, 422);
  assert.ok(bad.body.error.details.length > 0);

  assert.equal((await api('GET', '/api/public/stories', { auth: null })).body.items.length, 0);
  assert.equal((await api('POST', `/api/stories/${storyId}/publish`, { auth: editorToken })).status, 403);
  const after = await api('PUT', `/api/stories/${storyId}`, { body: { aboutAuthor: 'Writes about *maps*.', bibliography: 'One. *Book*. 2010.\nTwo. 2011.' } });
  assert.equal(after.status, 200, JSON.stringify(after.body));
  assert.equal((await api('PUT', `/api/stories/${storyId}`, { body: { bibliography: 'x'.repeat(20001) } })).status, 400, 'bibliography length is capped');
  // The cover is required to publish.
  const noCover = await api('POST', `/api/stories/${storyId}/publish`);
  assert.equal(noCover.status, 422, JSON.stringify(noCover.body));
  assert.deepEqual(noCover.body.error.details.map((d) => d.path), ['coverImage'], 'only the cover is missing');
  // Thumbnail crop: kept on the cover, checked, shown in the admin list.
  const crop = { x: 0, y: 0.1, w: 1, h: 0.6 };
  const withCover = await api('PUT', `/api/stories/${storyId}`, { body: { coverImage: { ...imageRef(img), crop } } });
  assert.equal(withCover.status, 200, JSON.stringify(withCover.body));
  assert.deepEqual(withCover.body.story.coverImage.crop, crop);
  assert.equal((await api('PUT', `/api/stories/${storyId}`, { body: { coverImage: { ...imageRef(img), crop: { ...crop, x: 2 } } } })).status, 400, 'crop is checked');
  assert.deepEqual((await api('GET', '/api/stories?search=light')).body.items[0].thumbnail.crop, crop, 'admin cards get the crop');
  const pub = await api('POST', `/api/stories/${storyId}/publish`);
  assert.equal(pub.status, 200, JSON.stringify(pub.body));
  assert.equal(pub.body.story.status, 'active');

  const list = await api('GET', '/api/public/stories', { auth: null });
  assert.equal(list.body.items.length, 1);
  assert.deepEqual(list.body.items[0].coverImage.crop, crop, 'the public card gets the crop');
  const detail = await api('GET', `/api/public/stories/${storyId}`, { auth: null });
  assert.equal(detail.body.story.scenes[0].animationSteps[1].zoomLevel, 2.5);
  assert.equal(detail.body.story.imageIds, undefined);
  assert.equal(detail.body.story.author, 'Ada', 'the byline is published');
  assert.equal(detail.body.story.aboutAuthor, 'Writes about *maps*.', 'about the author is published');
  assert.equal(detail.body.story.bibliography, 'One. *Book*. 2010.\nTwo. 2011.', 'the bibliography is published');

  // Editing the working copy does not change the live story until re-published.
  const upd = await api('PUT', `/api/stories/${storyId}`, { body: { title: 'The Lighthouse (edited)' } });
  assert.equal(upd.body.story.hasUnpublishedChanges, true);
  assert.equal((await api('GET', `/api/public/stories/${storyId}`, { auth: null })).body.story.title, 'The Lighthouse');

  await api('PATCH', `/api/stories/${storyId}/status`, { body: { status: 'inactive' } });
  assert.equal((await api('GET', '/api/public/stories', { auth: null })).body.items.length, 0);
  assert.equal((await api('GET', `/api/public/stories/${storyId}`, { auth: null })).status, 404);
  await api('PATCH', `/api/stories/${storyId}/status`, { body: { status: 'active' } });
  assert.equal((await api('GET', '/api/public/stories', { auth: null })).body.items.length, 1);
});

test('dashboard stats', async () => {
  const r = await api('GET', '/api/dashboard/stats');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.totals, { total: 2, active: 1, inactive: 0, draft: 1, live: 1, images: 1 });
  assert.equal(r.body.recentStories.length, 2);
});

test('image refcounting across duplicate and delete', async () => {
  assert.equal((await api('DELETE', `/api/uploads/${img.id}`)).status, 409);
  const dup = await api('POST', `/api/stories/${storyId}/duplicate`);
  assert.equal(dup.status, 201);
  assert.equal(dup.body.story.status, 'draft');
  // The copy gets its own folder with its own copy of the image.
  const copy = dup.body.story.scenes[0];
  assert.notEqual(copy.imageId, img.id);
  assert.ok(copy.imageUrl.startsWith(`/uploads/test-app/stories/${dup.body.story.folder}/`));
  assert.equal(await storedFiles(), 12, 'all six files copied');

  assert.equal((await api('DELETE', `/api/stories/${storyId}`, { auth: editorToken })).status, 403);
  assert.equal((await api('DELETE', `/api/stories/${storyId}`)).status, 204);
  assert.equal(await storedFiles(), 6, "the original's files are removed; the copy keeps its own");
  assert.equal((await api('GET', `/api/public/stories/${storyId}`, { auth: null })).status, 404);

  assert.equal((await api('DELETE', `/api/stories/${dup.body.story.id}`)).status, 204);
  assert.equal(await storedFiles(), 0, 'orphaned image removed from storage');
});

// ---- two people, or two tabs, on one story (CR5.2) ----------------------------------------
const storyInDb = (id) => Story.findById(id).lean();
const liveInDb = (id) => PublishedStory.findById(id).lean();
const put = (id, body, auth = token) => api('PUT', `/api/stories/${id}`, { body, auth });

/** A story with its own picture as cover and scene, ready to publish. */
async function sharedStory(title) {
  const [image] = (await upload(await pngBuffer(60, 40))).body.images;
  const r = await api('POST', '/api/stories', { body: { title, coverImage: imageRef(image), scenes: [createScene(image)] } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.story;
}

/** Runs `meanwhile` right before the next call of a model's method: something lands in between. */
function justBefore(t, model, method, meanwhile) {
  const original = model[method];
  const mocked = t.mock.method(model, method, async function run(...args) {
    mocked.mock.restore();
    await meanwhile();
    return original.apply(this, args);
  });
}

/** Sends a save and waits until it is in the database; its answer may have to wait longer. */
async function landSave(id, body, auth = editorToken) {
  const before = (await storyInDb(id)).contentVersion;
  const answer = put(id, body, auth);
  for (let i = 0; (await storyInDb(id)).contentVersion === before; i++) {
    assert.ok(i < 400, 'the save lands');
    await wait(5);
  }
  return { answer };
}

test('contentVersion goes up with content saves only, and every answer has it', async () => {
  const story = await sharedStory('Counting');
  assert.equal(story.contentVersion, 0);
  const saved = await put(story.id, { title: 'Counting on', contentVersion: 0 });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.story.contentVersion, 1);
  assert.equal((await put(story.id, { description: 'No number sent' })).body.story.contentVersion, 2, 'a save without the number still counts');
  assert.equal((await api('POST', `/api/stories/${story.id}/publish`, { body: { contentVersion: 2 } })).body.story.contentVersion, 2);
  assert.equal((await api('PATCH', `/api/stories/${story.id}/status`, { body: { status: 'inactive' } })).body.story.contentVersion, 2);
  assert.equal((await api('GET', `/api/stories/${story.id}`)).body.story.contentVersion, 2);
  assert.equal((await put(story.id, { title: 'X', contentVersion: -1 })).status, 400);

  const copy = await api('POST', `/api/stories/${story.id}/duplicate`);
  assert.equal(copy.body.story.contentVersion, 0, 'a copy starts at 0');
  await api('DELETE', `/api/stories/${copy.body.story.id}`);
  await api('DELETE', `/api/stories/${story.id}`);
});

test('a stale save is refused, says who saved and when, and changes nothing', async () => {
  const story = await sharedStory('Shared');
  assert.equal((await put(story.id, { title: 'Shared, by Ed', contentVersion: 0 }, editorToken)).status, 200);
  assert.equal((await api('POST', `/api/stories/${story.id}/publish`)).status, 200); // Ada, after Ed's save
  const before = [await storyInDb(story.id), await liveInDb(story.id), await storedFiles()];

  // Ada's page is from before Ed's save, and drops the picture.
  const stale = await put(story.id, { title: 'Shared, by Ada', coverImage: null, scenes: [], contentVersion: 0 });
  assert.equal(stale.status, 409);
  assert.deepEqual(stale.body.error, {
    message: 'Ed saved a newer version of this story. Your changes were not saved.',
    code: 'story_changed',
    data: { contentVersion: 1, savedAt: before[0].contentUpdatedAt.toISOString(), savedByName: 'Ed', savedByYou: false },
  }, 'the last to save the content, not Ada who published after');
  assert.notEqual(before[0].updatedAt.toISOString(), stale.body.error.data.savedAt, 'nor the time of publishing');
  assert.deepEqual([await storyInDb(story.id), await liveInDb(story.id), await storedFiles()], before);
  assert.equal((await fetch(base + story.scenes[0].imageUrl)).status, 200);

  const own = await put(story.id, { title: 'Other tab', contentVersion: 0 }, editorToken);
  assert.equal(own.body.error.data.savedByYou, true);
  assert.match(own.body.error.message, /^You saved a newer version of this story in another tab or device\./);
  assert.equal((await put(story.id, { status: 'draft', contentVersion: 0 })).status, 409, 'also with nothing to save, so the page never takes over the new number');
  await api('DELETE', `/api/stories/${story.id}`);
});

test('two saves from the same version: exactly one gets through', async (t) => {
  const story = await sharedStory('Race');
  for (let v = 0; v < 5; v++) {
    const both = await Promise.all([put(story.id, { title: 'Ada', contentVersion: v }), put(story.id, { title: 'Ed', contentVersion: v }, editorToken)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    const won = both.find((r) => r.status === 200).body.story;
    const now = await storyInDb(story.id);
    assert.deepEqual([now.title, now.contentVersion], [won.title, v + 1]);
  }
  // The other save lands after this one was checked, before it is written.
  justBefore(t, Story, 'findOneAndUpdate', () => put(story.id, { title: 'Ed first', contentVersion: 5 }, editorToken));
  assert.equal((await put(story.id, { title: 'Ada second', contentVersion: 5 })).status, 409);
  assert.equal((await storyInDb(story.id)).title, 'Ed first');
  // Without the number both go in, one on top of the other.
  justBefore(t, Story, 'findOneAndUpdate', () => put(story.id, { title: 'Ed again' }, editorToken));
  assert.equal((await put(story.id, { description: 'By Ada' })).body.story.contentVersion, 8);
  const last = await storyInDb(story.id);
  assert.deepEqual([last.title, last.titleLower, last.description], ['Ed again', 'ed again', 'By Ada']);
  await api('DELETE', `/api/stories/${story.id}`);
});

test('a save cannot change the status: an old page leaves a published story live', async () => {
  const story = await sharedStory('Live');
  await api('POST', `/api/stories/${story.id}/publish`);
  const onlyStatus = await storyInDb(story.id);
  assert.equal((await put(story.id, { status: 'draft' })).status, 200);
  assert.deepEqual(await storyInDb(story.id), onlyStatus, 'no content field: nothing changes');

  const saved = await put(story.id, { title: 'Live, edited', status: 'draft' });
  assert.equal(saved.status, 200);
  assert.deepEqual([saved.body.story.status, saved.body.story.isPublished, saved.body.story.hasUnpublishedChanges], ['active', true, true]);
  assert.equal((await api('GET', `/api/public/stories/${story.id}`, { auth: null })).body.story.title, 'Live');
  await api('DELETE', `/api/stories/${story.id}`);
});

test('publish and status changes in between do not refuse a save, and the flag stays true', async (t) => {
  const story = await sharedStory('Between');
  const status = (value) => api('PATCH', `/api/stories/${story.id}/status`, { body: { status: value } });
  const publish = (body) => api('POST', `/api/stories/${story.id}/publish`, { body });
  const state = async () => {
    const s = await storyInDb(story.id);
    return [s.status, s.isPublished, s.hasUnpublishedChanges, s.title, (await liveInDb(story.id))?.title];
  };

  // The page waits with version 0 while others publish and change the status.
  assert.equal((await publish()).body.story.hasUnpublishedChanges, false);
  await status('inactive');
  await status('active');
  assert.equal((await put(story.id, { title: 'One', contentVersion: 0 })).status, 200);
  assert.deepEqual(await state(), ['active', true, true, 'One', 'Between']);

  // The same, but between the check and the write of the save.
  await status('draft');
  justBefore(t, Story, 'findOneAndUpdate', () => publish());
  assert.equal((await put(story.id, { title: 'Two', contentVersion: 1 })).status, 200);
  assert.deepEqual(await state(), ['active', true, true, 'Two', 'One'], 'published during the save');
  justBefore(t, Story, 'findOneAndUpdate', () => status('draft'));
  assert.equal((await put(story.id, { title: 'Three', contentVersion: 2 })).status, 200);
  assert.deepEqual(await state(), ['draft', false, false, 'Three', undefined], 'unpublished during the save');

  // A save that lands while the live copy is being written.
  let save;
  justBefore(t, PublishedStory, 'replaceOne', async () => { save = await landSave(story.id, { title: 'Four', contentVersion: 3 }); });
  assert.equal((await publish({ contentVersion: 3 })).status, 200);
  assert.equal((await save.answer).status, 200);
  assert.deepEqual(await state(), ['active', true, true, 'Four', 'Three'], 'saved during publish');
  assert.equal((await publish({ contentVersion: 4 })).status, 200);
  assert.deepEqual(await state(), ['active', true, false, 'Four', 'Four']);

  // A status change does not put the content back that it read.
  justBefore(t, Story, 'updateOne', async () => { save = await landSave(story.id, { title: 'Five', contentVersion: 4 }); });
  assert.equal((await status('inactive')).status, 200);
  await save.answer;
  assert.deepEqual(await state(), ['inactive', true, true, 'Five', 'Four'], 'saved during a status change');
  await api('DELETE', `/api/stories/${story.id}`);
});

test('a stale publish is refused and the live copy stays as it is', async (t) => {
  const story = await sharedStory('Stale publish');
  const publish = (contentVersion) => api('POST', `/api/stories/${story.id}/publish`, { body: { contentVersion } });
  await publish(0);
  await put(story.id, { title: 'Not seen by Ada' }, editorToken);
  const before = [await storyInDb(story.id), await liveInDb(story.id)];
  const stale = await publish(0);
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.message, 'Ed saved a newer version of this story. It was not published.');
  assert.equal(stale.body.error.code, 'story_changed');
  assert.deepEqual([await storyInDb(story.id), await liveInDb(story.id)], before);

  // Ed's save lands after the check, before the story is marked published.
  let save;
  justBefore(t, Story, 'updateOne', async () => { save = await landSave(story.id, { title: 'Not seen either' }); });
  assert.equal((await publish(1)).status, 409);
  await save.answer;
  assert.deepEqual(await liveInDb(story.id), before[1]);
  await api('DELETE', `/api/stories/${story.id}`);
});

test('a story from before contentVersion counts as 0', async () => {
  const story = await sharedStory('Old');
  const makeOld = () => Story.collection.updateOne({ _id: story.id }, { $unset: { contentVersion: 1, contentUpdatedAt: 1, contentUpdatedBy: 1 } });
  await makeOld();
  assert.equal((await api('GET', `/api/stories/${story.id}`)).body.story.contentVersion, 0);
  assert.equal((await api('POST', `/api/stories/${story.id}/publish`, { body: { contentVersion: 0 } })).status, 200);
  assert.equal((await storyInDb(story.id)).hasUnpublishedChanges, false);
  const { updatedAt } = await storyInDb(story.id);
  const wrong = await put(story.id, { title: 'X', contentVersion: 3 });
  assert.deepEqual(wrong.body.error.data, { contentVersion: 0, savedAt: updatedAt.toISOString(), savedByName: 'Ada', savedByYou: true }, 'falls back to updatedBy / updatedAt');
  const both = await Promise.all([put(story.id, { title: 'Ada', contentVersion: 0 }), put(story.id, { title: 'Ed', contentVersion: 0 }, editorToken)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await storyInDb(story.id)).contentVersion, 1);
  await makeOld();
  assert.equal((await put(story.id, { title: 'No number' })).body.story.contentVersion, 1);
  await api('DELETE', `/api/stories/${story.id}`);
});

test('filing images during a newer save does not put older content back', async (t) => {
  const files = await storedFiles();
  const story = await sharedStory('Filing');
  const sceneOf = (image, title) => ({ ...createScene(image), title });
  const newImage = async () => (await upload(await pngBuffer(50, 50))).body.images[0];

  // The first save adds a picture; a newer one lands while its files are being moved.
  let image = await newImage();
  let save;
  justBefore(t, Image, 'updateOne', async () => {
    save = await landSave(story.id, { title: 'Newer', scenes: [sceneOf(image, 'new caption')], contentVersion: 1 });
  });
  const first = await put(story.id, { title: 'Older', scenes: [sceneOf(image, 'old caption')], contentVersion: 0 });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal((await save.answer).status, 200);
  let now = await storyInDb(story.id);
  assert.deepEqual([now.title, now.scenes[0].title, now.contentVersion], ['Newer', 'new caption', 2]);
  assert.match(now.scenes[0].imageUrl, /\/stories\/filing-/, 'the newer content has the filed link');
  assert.equal((await fetch(base + now.scenes[0].imageUrl)).status, 200);
  assert.equal((await fetch(base + image.url)).status, 404, 'old files removed');
  // The older save's answer keeps its own content and number, so its page is refused next time.
  assert.deepEqual([first.body.story.title, first.body.story.contentVersion], ['Older', 1]);
  assert.equal(first.body.story.scenes[0].imageUrl, now.scenes[0].imageUrl);
  assert.equal((await put(story.id, { title: 'Older still', contentVersion: 1 })).status, 409);

  // The newer save no longer uses the picture: nothing of it is left.
  image = await newImage();
  const kept = now.scenes;
  justBefore(t, Image, 'updateOne', async () => {
    save = await landSave(story.id, { title: 'Without it', scenes: kept, contentVersion: 3 });
  });
  await put(story.id, { scenes: [...kept, sceneOf(image, 'extra')], contentVersion: 2 });
  assert.equal((await save.answer).status, 200);
  now = await storyInDb(story.id);
  assert.deepEqual([now.title, now.scenes.length, now.contentVersion], ['Without it', 1, 4]);
  assert.equal(await Image.countDocuments({ _id: image.id }), 0);

  // A picture of another story is copied once, also when the filing starts again.
  const other = await sharedStory('Other');
  justBefore(t, Image, 'create', async () => {
    save = await landSave(story.id, { title: 'Newest', contentVersion: 5 });
  });
  const copied = await put(story.id, { scenes: [...kept, { ...other.scenes[0], sceneId: 'scene_other' }], contentVersion: 4 });
  assert.equal((await save.answer).status, 200);
  now = await storyInDb(story.id);
  assert.equal(now.title, 'Newest');
  assert.notEqual(now.scenes[1].imageId, other.scenes[0].imageId);
  assert.equal(copied.body.story.scenes[1].imageId, now.scenes[1].imageId);
  assert.equal(await Image.countDocuments({ owner: story.id }), now.imageIds.length, 'no unused copies');

  await api('DELETE', `/api/stories/${story.id}`);
  await api('DELETE', `/api/stories/${other.id}`);
  assert.equal(await storedFiles(), files, 'no files left behind');
});

test('unknown routes and bad ids', async () => {
  assert.equal((await api('GET', '/api/nope')).status, 404);
  assert.equal((await api('GET', '/api/stories/bad$id')).status, 400);
  assert.equal((await api('GET', '/api/stories/doesnotexist')).status, 404);
});

test('intro footer settings: defaults, admin-only save, link validation, public read', async () => {
  const def = await api('GET', '/api/settings/footer');
  assert.equal(def.status, 200);
  assert.deepEqual(def.body.footer.buttons.map((b) => b.type), ['like', 'copyLink', 'cite', 'facebook', 'x', 'share']);
  assert.equal(def.body.footer.logo, null);

  const footer = {
    brandName: 'My Museum',
    showBrandName: true,
    showLogo: true,
    logo: { imageId: null, url: '/uploads/story-images/abc/full.webp' },
    buttons: [
      { type: 'instagram', enabled: true, mode: 'link', url: 'https://www.instagram.com/my.museum' },
      { type: 'facebook', enabled: true, mode: 'share', url: '' },
    ],
  };
  assert.equal((await api('PUT', '/api/settings/footer', { auth: editorToken, body: footer })).status, 403);
  const bad = await api('PUT', '/api/settings/footer', { body: { ...footer, buttons: [{ type: 'instagram', enabled: true, mode: 'link', url: 'not a link' }] } });
  assert.equal(bad.status, 422);
  assert.equal((await api('PUT', '/api/settings/footer', { body: { ...footer, buttons: [{ type: 'tiktok', enabled: true, mode: 'link', url: '' }] } })).status, 400);

  const ok = await api('PUT', '/api/settings/footer', { body: footer });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.footer.brandName, 'My Museum');

  const pub = await api('GET', '/api/public/settings', { auth: null });
  assert.equal(pub.status, 200);
  assert.equal(pub.body.footer.buttons[0].url, 'https://www.instagram.com/my.museum');
  assert.match(pub.body.footer.logo.url, /^http:\/\/127\.0\.0\.1:\d+\/uploads\//, 'logo link made absolute for other apps');

  const reset = await api('DELETE', '/api/settings/footer');
  assert.equal(reset.body.footer.brandName, 'Museum of Art & Photography');
});

test('uploaded fonts: admin-only upload, file checks, replace a weight, usage count, delete', async () => {
  const fontFile = (tag) => Buffer.concat([Buffer.from(tag, 'latin1'), Buffer.alloc(64, 1)]);
  const send = (family, files, variants, auth = token) => {
    const form = new FormData();
    form.append('family', family);
    form.append('variants', JSON.stringify(variants));
    files.forEach(([buf, name]) => form.append('files', new Blob([buf]), name));
    return api('POST', '/api/fonts', { form, auth });
  };
  const before = await storedFontFiles();

  assert.equal((await send('Geometria', [[fontFile('wOF2'), 'Geometria.woff2']], [{ weight: 400, style: 'normal' }], editorToken)).status, 403);
  assert.equal((await send('Geometria', [[Buffer.from('<html>hi</html>'), 'Geometria.woff2']], [{ weight: 400, style: 'normal' }])).status, 400, 'content is checked, not just the name');
  assert.equal((await send('Geometria', [[fontFile('wOF2'), 'evil.exe']], [{ weight: 400, style: 'normal' }])).status, 400);
  assert.equal((await send('Inter', [[fontFile('wOF2'), 'a.woff2']], [{ weight: 400, style: 'normal' }])).status, 409, 'built-in name');
  assert.equal((await send('Bad"name', [[fontFile('wOF2'), 'a.woff2']], [{ weight: 400, style: 'normal' }])).status, 400);
  assert.equal((await send('Geometria', [[fontFile('wOF2'), 'a.woff2'], [fontFile('wOFF'), 'b.woff']], [{ weight: 400, style: 'normal' }, { weight: 400, style: 'normal' }])).status, 400, 'same weight twice');

  const up = await send('Geometria', [[fontFile('wOF2'), 'Geometria-Regular.woff2'], [fontFile('\0\x01\0\0'), 'Geometria-BoldItalic.ttf']], [{ weight: 400, style: 'normal' }, { weight: 700, style: 'italic' }]);
  assert.equal(up.status, 201, JSON.stringify(up.body));
  const font = up.body.font;
  assert.deepEqual(font.files.map((f) => [f.key, f.format]), [['400-normal', 'woff2'], ['700-italic', 'ttf']]);
  assert.equal(font.files[0].path, undefined, 'storage path stays private');
  const file = await fetch(base + font.files[0].url);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'font/woff2');
  assert.equal(await storedFontFiles(), before + 2);

  // Same weight again replaces the old file; the name matches case-insensitively.
  const again = await send('geometria', [[fontFile('wOFF'), 'Geometria-Regular.woff']], [{ weight: 400, style: 'normal' }]);
  assert.equal(again.status, 201);
  assert.equal(again.body.font.id, font.id);
  assert.equal(again.body.font.files.find((f) => f.key === '400-normal').format, 'woff');
  assert.equal(await storedFontFiles(), before + 2, 'replaced file removed');

  // Usage: a story using the font is counted.
  const story = await api('POST', '/api/stories', { body: { title: 'Fonts', intro: { textElements: [createTextElement({ content: 'Hi', fontFamily: 'Geometria' })] } } });
  assert.equal(story.status, 201, JSON.stringify(story.body));
  const list = await api('GET', '/api/fonts', { auth: editorToken });
  assert.equal(list.status, 200);
  assert.equal(list.body.fonts[0].usedBy, 1);

  const pub = await api('GET', '/api/public/fonts', { auth: null });
  assert.match(pub.body.fonts[0].files[0].url, /^http:\/\/127\.0\.0\.1:\d+\/uploads\/fonts\//);

  assert.equal((await api('DELETE', `/api/fonts/${font.id}/files/700-italic`)).body.font.files.length, 1);
  assert.equal((await api('DELETE', `/api/fonts/${font.id}`, { auth: editorToken })).status, 403);
  assert.equal((await api('DELETE', `/api/fonts/${font.id}`)).status, 204);
  assert.equal((await api('GET', '/api/fonts')).body.fonts.length, 0);
  assert.equal(await storedFontFiles(), before, 'font files removed');
  await api('DELETE', `/api/stories/${story.body.story.id}`);
});
