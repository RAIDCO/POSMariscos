import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { CameraView } from './CameraView';
import { FrameView } from './FrameView';

/** From the camera, or from a file that was already chosen, to a small square photo. */
export function PhotoModal({
  file,
  onUpload,
  onDone,
  onClose,
}: {
  /** null opens the camera. */
  file: HTMLCanvasElement | null;
  onUpload: () => void;
  onDone: (photo: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [taken, setTaken] = useState<HTMLCanvasElement | null>(null);
  const picture = file ?? taken;
  return (
    <Modal
      title={picture ? 'Acomoda la foto' : 'Tomar foto'}
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      {picture ? (
        <FrameView
          picture={picture}
          againLabel={file ? 'Elegir otra' : 'Tomar otra'}
          onAgain={file ? onUpload : () => setTaken(null)}
          onDone={onDone}
        />
      ) : (
        <CameraView onTaken={setTaken} onUpload={onUpload} onCancel={onClose} />
      )}
    </Modal>
  );
}
