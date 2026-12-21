import * as ImagePicker from 'expo-image-picker';

/**
 * iPhone gallery photos are usually HEIC. expo-image-picker hands HEIC files
 * over unchanged whatever `quality` is set to, and the Closette API (and
 * Android) only read JPEG, PNG and WebP. "Compatible" makes iOS convert the
 * photo to JPEG before the app gets it. Android ignores this option.
 *
 * Spread it into every launchImageLibraryAsync call.
 */
export const COMPATIBLE_PHOTO = {
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
} satisfies ImagePicker.ImagePickerOptions;

const READABLE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const UNREADABLE_EXTENSION = /\.(heic|heif|avif|tiff?|bmp|gif)$/i;

/**
 * Safety net in case a photo still arrives in a format the API can't read.
 * Returns a message to show the user, or null when the photo is fine.
 */
export function unreadablePhotoMessage(asset: ImagePicker.ImagePickerAsset): string | null {
  const type = asset.mimeType?.toLowerCase();
  const path = (asset.uri.split('?')[0] ?? asset.uri).toLowerCase();
  const unreadable = type ? !READABLE_TYPES.has(type) : UNREADABLE_EXTENSION.test(path);
  if (!unreadable) {
    return null;
  }
  return 'This photo is in a format Closette cannot read yet (often HEIC on iPhone). Take it with the camera instead, or set iPhone Settings > Camera > Formats to Most Compatible.';
}
