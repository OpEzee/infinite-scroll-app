import test from 'node:test';
import assert from 'node:assert/strict';
import { missingPictures } from '../src/admin/lib/missingPictures.js';

const story = {
  coverImage: { imageId: 'a', url: '/a-full', thumbUrl: '/a' },
  intro: { imageId: 'c', imageUrl: '/c-full', thumbUrl: '/c' },
  scenes: [
    { imageId: 'a', imageUrl: '/a-full', thumbUrl: '/a' },
    { imageId: 'b', imageUrl: '/b-full', thumbUrl: '/b', title: 'The loom' },
    { imageId: 'c', imageUrl: '/c-full', thumbUrl: '/c' },
  ],
};
const filed = (...ids) => Object.fromEntries(ids.map((id) => [id, { imageId: `${id}2`, url: '', thumbUrl: '' }]));
const onlyLoads = (...good) => {
  const tried = [];
  return Object.assign(async (url) => { tried.push(url); return good.includes(url); }, { tried });
};

test('missing pictures: named by where they are used', async () => {
  assert.deepEqual(await missingPictures(story, filed('a', 'b', 'c'), onlyLoads()), []);
  assert.deepEqual(await missingPictures(story, filed('a', 'c'), onlyLoads()), ['scene 2 (The loom)']);
  assert.deepEqual(await missingPictures(story, filed('b'), onlyLoads()), ['cover image, scene 1', 'scene 3, introduction background']);
  assert.deepEqual(await missingPictures({ coverImage: null, intro: { imageId: null }, scenes: [] }, undefined, onlyLoads()), []);
});

test('missing pictures: one the server did not file counts only if its file does not load', async () => {
  const some = onlyLoads('/a');
  assert.deepEqual(await missingPictures(story, filed('c'), some), ['scene 2 (The loom)']);
  assert.deepEqual(some.tried, ['/a', '/b']); // each file once, and not the filed one
  assert.deepEqual(await missingPictures(story, {}, onlyLoads('/a', '/c')), ['scene 2 (The loom)']);
});
