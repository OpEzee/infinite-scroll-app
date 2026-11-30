/**
 * Adds the smaller image sizes (960 and 1920 px) to images uploaded before the player could
 * pick sizes, so phones and laptops stop downloading the full 3840 px files for them.
 * New uploads get these (and 5120 for large originals) automatically.
 *
 *   npm run images:sizes -- --dry-run    list what would be made, change nothing
 *   npm run images:sizes                 make the files and record them
 *
 * Safe to run again: images that already have sizes are skipped.
 */
import { parseArgs } from 'node:util';
import { connectDb, disconnectDb } from '../src/config/db.js';
import { Image } from '../src/models/index.js';
import { addMissingVariants } from '../src/services/imageService.js';

const { values } = parseArgs({ options: { 'dry-run': { type: 'boolean', default: false } } });
const dryRun = values['dry-run'];

await connectDb();
const images = await Image.find({ $or: [{ variants: { $exists: false } }, { variants: { $size: 0 } }], owner: { $ne: 'settings' } }).lean();
console.log(`${images.length} image(s) without extra sizes${dryRun ? ' (dry run)' : ''}`);
let made = 0;
let failed = 0;
for (const image of images) {
  try {
    const boxes = await addMissingVariants(image, { dryRun });
    if (boxes.length) made += 1;
    console.log(`  ${image._id}  ${image.width}×${image.height}  ${boxes.length ? `→ ${boxes.join(', ')} px` : 'already small, skipped'}`);
  } catch (err) {
    failed += 1;
    console.warn(`  ${image._id}  ! ${err.message}`);
  }
}
console.log(`${dryRun ? 'Would add' : 'Added'} sizes to ${made} image(s)${failed ? `, ${failed} failed` : ''}.`);
await disconnectDb();
