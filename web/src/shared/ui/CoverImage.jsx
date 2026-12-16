import { COVER_CARD_ASPECT, coverCropStyle, coverImageSrc } from '../engine/coverCrop.js';

/**
 * The cover picture of a story card, showing the thumbnail crop (coverImage.crop) the editor
 * chose. Place it inside a `position: relative; overflow: hidden` box of shape `aspect`; the
 * picture fills that box. Without a crop, or without the image size, it shows the centre.
 */
export function CoverImage({ image, aspect = COVER_CARD_ASPECT, alt = '', loading = 'lazy', className = '' }) {
  const src = coverImageSrc(image);
  if (!src) return null;
  const crop = coverCropStyle(image.crop, image.width, image.height, aspect);
  const style = crop
    ? { position: 'absolute', maxWidth: 'none', maxHeight: 'none', ...crop }
    : { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' };
  return <img src={src} alt={alt} loading={loading} decoding="async" draggable={false} className={className} style={style} />;
}
