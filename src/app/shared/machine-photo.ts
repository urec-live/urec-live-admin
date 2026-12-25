import { environment } from '../../environments/environment';
import { SavedEquipment } from '../core/models/equipment.model';

const LONG_EDGE = 1600;

/** Where the browser can load a machine's picture, or null when it has none (some old rows hold placeholder links). */
export function photoUrl(url: string | null | undefined): string | null {
  if (!url || /via\.placeholder\.com|placehold\.co|dummyimage\.com/i.test(url)) return null;
  return url.startsWith('/') ? new URL(environment.apiUrl).origin + url : url;
}

/**
 * A picture ready to upload: a JPEG at most 1600 px on its longer side, turned the way the camera held it.
 * Rejects when the browser can't read the file.
 */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, LONG_EDGE / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const draw = canvas.getContext('2d')!;
    draw.fillStyle = '#fff'; // JPEG has no transparency, which would turn black
    draw.fillRect(0, 0, canvas.width, canvas.height);
    draw.imageSmoothingQuality = 'high';
    draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((jpeg) => (jpeg ? resolve(jpeg) : reject(new Error('No JPEG'))), 'image/jpeg', 0.85),
    );
  } finally {
    picture.close();
  }
}

/** The message after saving a machine: "Equipment added", or the same plus that its picture didn't make it. */
export function savedMessage(message: string, saved: SavedEquipment): string {
  return saved.photoFailed ? `${message}, but not its picture. Edit it to try again.` : message;
}
