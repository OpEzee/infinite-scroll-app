const lastJob = new Map();

/**
 * Runs `job` once the earlier jobs given for the same key are done, whether they worked or
 * not, and resolves (or fails) with its result. Used per story for work that touches both its
 * published copy and its image files, which one database write cannot cover. The queue is in
 * memory: it orders the work of one server process. Never call it from inside a job of the
 * same key, which would wait for itself.
 */
export function inOrder(key, job) {
  const result = (lastJob.get(key) || Promise.resolve()).then(() => job());
  const done = result.catch(() => {}).then(() => {
    if (lastJob.get(key) === done) lastJob.delete(key);
  });
  lastJob.set(key, done);
  return result;
}
