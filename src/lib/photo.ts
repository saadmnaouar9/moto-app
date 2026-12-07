import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_MAX_WIDTH = 1600;
export const PHOTO_ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'] as const;
/** HEIC/HEIF (iPhone) is accepted as input and converted to JPEG by processing. */
const CONVERTIBLE = ['image/heic', 'image/heif'];

export type PhotoProblem = 'type' | 'size' | 'dimensions';

export interface PhotoAssetInfo { mimeType?: string | null; fileSize?: number | null; width?: number; height?: number }

/** Pure checks on what the picker reports, before any heavy processing. */
export function validatePhotoAsset(a: PhotoAssetInfo): { ok: true } | { ok: false; problem: PhotoProblem } {
  const mime = (a.mimeType ?? '').toLowerCase();
  if (mime && !(PHOTO_ACCEPTED as readonly string[]).includes(mime) && !CONVERTIBLE.includes(mime)) return { ok: false, problem: 'type' };
  if (a.width !== undefined && a.height !== undefined && (a.width < 64 || a.height < 64)) return { ok: false, problem: 'dimensions' };
  // Raw originals can be large; only reject absurd sizes up front, the compressed result is checked again.
  if (a.fileSize != null && a.fileSize > 40 * 1024 * 1024) return { ok: false, problem: 'size' };
  return { ok: true };
}

export type PickSource = 'library' | 'camera';
export type PickResult =
  | { status: 'ok'; uri: string; width: number; height: number }
  | { status: 'cancelled' }
  | { status: 'denied'; source: PickSource }
  | { status: 'invalid'; problem: PhotoProblem }
  | { status: 'error' };

/** Asks for permission, lets the user pick/take a photo, validates, then resizes + compresses to JPEG. */
export async function pickMotorcyclePhoto(source: PickSource, opts: { crop?: boolean } = {}): Promise<PickResult> {
  try {
    const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return { status: 'denied', source };
    const crop = opts.crop ?? true; // receipts are kept uncropped so nothing on them is cut off
    const pickerOpts: ImagePicker.ImagePickerOptions = crop ? { mediaTypes: ['images'], allowsEditing: true, aspect: [16, 10], quality: 1 } : { mediaTypes: ['images'], quality: 1 };
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(pickerOpts) : await ImagePicker.launchImageLibraryAsync(pickerOpts);
    if (res.canceled || !res.assets?.[0]) return { status: 'cancelled' };
    const asset = res.assets[0];
    const check = validatePhotoAsset(asset);
    if (!check.ok) return { status: 'invalid', problem: check.problem };

    const out = await ImageManipulator.manipulateAsync(
      asset.uri,
      asset.width > PHOTO_MAX_WIDTH ? [{ resize: { width: PHOTO_MAX_WIDTH } }] : [],
      { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
    );
    const size = (await (await fetch(out.uri)).blob()).size;
    if (size > PHOTO_MAX_BYTES) return { status: 'invalid', problem: 'size' };
    return { status: 'ok', uri: out.uri, width: out.width, height: out.height };
  } catch {
    return { status: 'error' };
  }
}
