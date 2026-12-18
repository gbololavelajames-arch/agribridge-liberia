export interface ValidatedAvatar {
  base64Data: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

const MAX_AVATAR_BYTES = 1_500_000;

export function validateAndExtractAvatar(dataUrl: unknown): ValidatedAvatar | null {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return null;
  }

  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return null;
  }

  const rawMime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64Payload = match[2];

  const buffer = Buffer.from(base64Payload, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_AVATAR_BYTES) {
    return null;
  }

  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (rawMime === 'image/jpeg' && !isJpeg) return null;
  if (rawMime === 'image/png' && !isPng) return null;
  if (rawMime === 'image/webp' && !isWebp) return null;

  return {
    base64Data: base64Payload,
    mimeType: rawMime as 'image/jpeg' | 'image/png' | 'image/webp',
  };
}

export function buildAvatarUrl(
  userId: string,
  avatarUpdatedAt: Date | string | null | undefined,
  hasAvatar: boolean
): string | null {
  if (!hasAvatar) return null;
  const version = avatarUpdatedAt ? new Date(avatarUpdatedAt).getTime() : 1;
  return `/api/profiles/${encodeURIComponent(userId)}/avatar?v=${version}`;
}
