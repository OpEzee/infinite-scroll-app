import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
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
const { createScene, createTextElement, imageRef } = await import('../../shared/engine/defaults.js');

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
