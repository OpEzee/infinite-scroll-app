/**
 * A picture in the builder while it changes: its preview at once (blurred while the full file
 * takes time), then the full file over it. `picture` comes from the admin's `usePicture`.
 * `className` and `style` place every layer the way a single <img> would be placed.
 * `scale` is the scale these layers are drawn at, so the blur looks the same at any zoom.
 */
export function PictureLayers({ picture, className = '', style, scale = 1, onLoad }) {
  const { key, preview, src, waiting, sharpening, failed } = picture;
  const img = { className, style, alt: '', draggable: false, decoding: 'sync', onLoad };
  const blur = `calc(var(--u, 0.5px) * ${8 / scale})`;
  // Each picture gets its own elements: a browser keeps an element's old picture until the new
  // file is there, which is right for a sharper file of the same picture and wrong for another.
  return (
    <>
      {preview && (!src || sharpening) && <img {...img} key={`${key} preview`} src={preview} />}
      {preview && !failed && (waiting || sharpening) && (
        <img {...img} key={`${key} blur`} src={preview} className={`${className} sp-pic-blur`} style={{ ...style, '--sp-pic-blur': blur }} />
      )}
      {src && <img {...img} key={`${key} full`} src={src} className={`${className}${sharpening ? ' sp-pic-sharpen' : ''}`} />}
    </>
  );
}
