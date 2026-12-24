import React, { useRef, useState } from 'react';
import { Camera, ImageUp, Shapes, Trash2 } from 'lucide-react';
import { knownIcon, suggestIcon } from '../../../domain/product-icons';
import { ProductArt } from '../../components/art/ProductArt';
import type { Notify } from '../../components/layout/navigation-types';
import { PhotoModal } from '../../components/photo/PhotoModal';
import { openPicture } from '../../components/photo/picture-files';
import { useProductPhoto } from '../../components/products/product-photos';
import { Button } from '../../components/ui/controls';
import { IconPicker } from './IconPicker';
import type { ProductDraft } from './product-draft';

/** The product's picture: a photo, a drawing, or nothing at all. */
export function PictureField({
  draft,
  set,
  productId,
  photoAt,
  categoryName,
  onNotify,
}: {
  draft: ProductDraft;
  set: (patch: Partial<ProductDraft>) => void;
  productId: string | undefined;
  photoAt: string | null;
  categoryName: string | undefined;
  onNotify: Notify;
}): React.JSX.Element {
  const [picking, setPicking] = useState(false);
  /** 'camera', or the file that is being framed. */
  const [photo, setPhoto] = useState<'camera' | HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const saved = useProductPhoto(productId, photoAt);

  const shownPhoto = draft.photo === undefined ? saved : draft.photo;
  const icon = shownPhoto ? null : knownIcon(draft.icon);
  const blank = !shownPhoto && !icon;
  const suggested = blank ? suggestIcon(draft.name, categoryName) : null;

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPhoto(await openPicture(file));
    } catch {
      onNotify('Ese archivo no se pudo abrir. Usa una foto JPG o PNG.', 'error');
    }
  };
  const chooseIcon = (id: string) => {
    set({ icon: id, photo: null });
    setPicking(false);
  };

  return (
    <div className="max-w-[190px] sm:max-w-none">
      <div className="grid aspect-square w-full place-items-center overflow-hidden rounded-2xl bg-hielo">
        {shownPhoto ? (
          <img src={shownPhoto} alt="" className="h-full w-full object-cover" />
        ) : icon ? (
          <ProductArt icon={icon} className="h-[70%] w-[70%]" />
        ) : (
          suggested && (
            <button
              type="button"
              onClick={() => chooseIcon(suggested)}
              className="press grid h-full w-full place-items-center gap-0 rounded-2xl p-4 text-[13px] font-bold text-ink-muted hover:bg-pino-wash hover:text-pino"
            >
              <ProductArt icon={suggested} className="h-20 w-20 opacity-40" />
              Usar este dibujo
            </button>
          )
        )}
      </div>

      <div className="mt-2 grid gap-1.5">
        <Button className="w-full" onClick={() => setPhoto('camera')}>
          <Camera className="h-4 w-4" />
          Tomar foto
        </Button>
        <Button className="w-full" onClick={() => fileRef.current?.click()}>
          <ImageUp className="h-4 w-4" />
          Subir foto
        </Button>
        <Button className="w-full" onClick={() => setPicking(true)}>
          <Shapes className="h-4 w-4" />
          Elegir dibujo
        </Button>
        {!blank && (
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => set({ icon: null, photo: null })}
          >
            <Trash2 className="h-4 w-4" />
            Dejar en blanco
          </Button>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        aria-label="Subir foto"
        className="hidden"
        onChange={(e) => {
          void openFile(e.target.files?.[0]);
          e.target.value = ''; // so the same file can be chosen again
        }}
      />
      {picking && (
        <IconPicker value={icon} onChoose={chooseIcon} onClose={() => setPicking(false)} />
      )}
      {photo && (
        <PhotoModal
          file={photo === 'camera' ? null : photo}
          onUpload={() => fileRef.current?.click()}
          onDone={(done) => {
            set({ photo: done });
            setPhoto(null);
          }}
          onClose={() => setPhoto(null)}
        />
      )}
    </div>
  );
}
