import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { app } from '../app';
import type { GameState } from '../game/state';
import { dayOf, formatDate } from '../game/time';
import { drawCrewPhoto } from '../render/crewPhoto';
import './crewPhoto.css';

function Print({ s }: { s: GameState }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    drawCrewPhoto(canvas.current!, s, app.renderer!);
  }, [s]);
  return <canvas ref={canvas} role="img" aria-label={s.crew.map((c) => c.name).join(', ') + ' at Northgate Mall'} />;
}

function PhotoViewer({ s, close }: { s: GameState; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => ref.current!.showModal(), []);
  function download() {
    const a = document.createElement('a');
    a.href = ref.current!.querySelector('canvas')!.toDataURL();
    a.download = `Mall Bats - ${formatDate(dayOf(s.time))}.png`;
    a.click();
  }
  return (
    <dialog class="photo-viewer" ref={ref} aria-label="Crew photo" onClose={close} onKeyDown={(e) => e.stopPropagation()}>
      <Print s={s} />
      <div class="modal-choices">
        <button class="btn big ghost" onClick={() => ref.current!.close()}>Done</button>
        <button class="btn big" onClick={download}>Save photo</button>
      </div>
    </dialog>
  );
}

export function CrewPhoto({ s, thumbnail = false }: { s: GameState; thumbnail?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!s.crew.length) return null;
  return (
    <>
      <button class={thumbnail ? 'photo-thumb' : ''} onClick={() => setOpen(true)}>
        {thumbnail && <Print s={s} />}
        <span>Crew photo</span>
      </button>
      {open && <PhotoViewer s={s} close={() => setOpen(false)} />}
    </>
  );
}
