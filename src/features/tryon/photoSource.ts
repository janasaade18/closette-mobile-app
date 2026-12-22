/**
 * Try-on photos are private, so the server hands out a new signed link on every
 * visit. expo-image saves a photo under its link, so without a fixed cacheKey
 * the phone downloads the same photo again each time.
 */
export function photoSource(url: string) {
  return { uri: url, cacheKey: url.split('?')[0] };
}
