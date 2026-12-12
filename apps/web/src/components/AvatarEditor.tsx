import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Minus, Plus, RotateCcw, X } from 'lucide-react';

const VIEW = 260; // size of the round crop window on screen, in px
const OUTPUT = 512; // size of the saved square photo, in px

type Offset = { x: number; y: number };

/**
 * Crops a chosen picture to a square profile photo. Drag (or use the arrow
 * keys) to position it and zoom with the slider or mouse wheel. The crop is
 * done in the browser, so only the small finished photo is uploaded.
 */
export default function AvatarEditor({
  file,
  busy,
  error,
  onCancel,
  onSave,
}: {
  file: File | null;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSave: (photo: Blob) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; start: Offset } | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (file && !el.open) el.showModal();
    if (!file && el.open) el.close();
  }, [file]);

  // Decode the chosen file. Everything resets for each new picture.
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    let live = true;
    img.onload = () => {
      if (!live) return;
      setImage(img);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setLoadError('');
    };
    img.onerror = () => live && setLoadError('That file could not be opened as a picture.');
    img.src = url;
    return () => {
      live = false;
      URL.revokeObjectURL(url);
      setImage(null);
    };
  }, [file]);

  // The picture always covers the crop window: at zoom 1 its short side fits exactly.
  const base = image ? Math.max(VIEW / image.naturalWidth, VIEW / image.naturalHeight) : 1;
  const width = image ? image.naturalWidth * base * zoom : VIEW;
  const height = image ? image.naturalHeight * base * zoom : VIEW;
  const clamp = (o: Offset, w = width, h = height): Offset => ({
    x: Math.max(-(w - VIEW) / 2, Math.min((w - VIEW) / 2, o.x)),
    y: Math.max(-(h - VIEW) / 2, Math.min((h - VIEW) / 2, o.y)),
  });
  const position = clamp(offset);

  function zoomTo(next: number) {
    const z = Math.max(1, Math.min(4, next));
    if (!image) return setZoom(z);
    // Keep the same spot under the centre of the window while zooming.
    const ratio = z / zoom;
    setZoom(z);
    setOffset(
      clamp(
        { x: position.x * ratio, y: position.y * ratio },
        image.naturalWidth * base * z,
        image.naturalHeight * base * z,
      ),
    );
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, start: position };
  }
  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    setOffset(clamp({ x: d.start.x + e.clientX - d.x, y: d.start.y + e.clientY - d.y }));
  }

  function save() {
    if (!image) return;
    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const scale = OUTPUT / VIEW;
    // JPEG has no transparency, so transparent pictures get a white background.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, OUTPUT, OUTPUT);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      image,
      ((VIEW - width) / 2 + position.x) * scale,
      ((VIEW - height) / 2 + position.y) * scale,
      width * scale,
      height * scale,
    );
    canvas.toBlob((blob) => blob && onSave(blob), 'image/jpeg', 0.9);
  }

  return (
    <dialog
      ref={dialog}
      className="request-dialog avatar-editor"
      aria-labelledby="avatar-editor-title"
      onClose={onCancel}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="request-dialog-body">
        <div className="request-dialog-head">
          <div>
            <div className="eyebrow">Profile photo</div>
            <h2 id="avatar-editor-title">Position your photo</h2>
          </div>
          <button type="button" className="icon-button" onClick={onCancel} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {loadError ? (
          <div role="alert" className="alert alert-error">
            {loadError}
          </div>
        ) : (
          <>
            <div
              className="avatar-crop"
              style={{ width: VIEW, height: VIEW }}
              tabIndex={0}
              role="application"
              aria-label="Photo position. Drag, or use the arrow keys to move and + or - to zoom."
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
              onWheel={(e) => zoomTo(zoom - e.deltaY * 0.0015)}
              onKeyDown={(e) => {
                const step = e.shiftKey ? 30 : 8;
                const moves: Record<string, Offset> = {
                  ArrowLeft: { x: step, y: 0 },
                  ArrowRight: { x: -step, y: 0 },
                  ArrowUp: { x: 0, y: step },
                  ArrowDown: { x: 0, y: -step },
                };
                if (moves[e.key]) {
                  e.preventDefault();
                  setOffset(
                    clamp({ x: position.x + moves[e.key].x, y: position.y + moves[e.key].y }),
                  );
                } else if (e.key === '+' || e.key === '=') zoomTo(zoom + 0.1);
                else if (e.key === '-') zoomTo(zoom - 0.1);
              }}
            >
              {image && (
                <img
                  src={image.src}
                  alt=""
                  draggable={false}
                  style={{
                    width,
                    height,
                    transform: `translate(${(VIEW - width) / 2 + position.x}px, ${(VIEW - height) / 2 + position.y}px)`,
                  }}
                />
              )}
              <span className="avatar-crop-ring" aria-hidden="true" />
            </div>
            <div className="avatar-zoom">
              <button
                type="button"
                className="icon-button"
                onClick={() => zoomTo(zoom - 0.2)}
                aria-label="Zoom out"
              >
                <Minus size={16} />
              </button>
              <input
                type="range"
                min={1}
                max={4}
                step={0.01}
                value={zoom}
                onChange={(e) => zoomTo(Number(e.target.value))}
                aria-label="Zoom"
              />
              <button
                type="button"
                className="icon-button"
                onClick={() => zoomTo(zoom + 0.2)}
                aria-label="Zoom in"
              >
                <Plus size={16} />
              </button>
              <button
                type="button"
                className="icon-button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                aria-label="Reset position"
                title="Reset"
              >
                <RotateCcw size={16} />
              </button>
            </div>
          </>
        )}
        {error && (
          <div role="alert" className="alert alert-error">
            {error}
          </div>
        )}
        <div className="form-actions">
          <button type="button" className="button button-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-dark"
            onClick={save}
            disabled={!image || busy}
          >
            {busy ? 'Saving…' : 'Save photo'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
