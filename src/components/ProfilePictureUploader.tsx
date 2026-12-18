import { useRef, useState } from 'react';
import { Camera, Trash2, Upload } from 'lucide-react';
import { processProfileImageFile } from '../lib/imageUtils.ts';
import { UserAvatar } from './UserAvatar.tsx';

interface ProfilePictureUploaderProps {
  name: string;
  currentAvatarUrl: string | null;
  disabled?: boolean;
  onSelectDataUrl: (dataUrl: string) => void | Promise<void>;
  onRemove?: () => void | Promise<void>;
  compact?: boolean;
}

export function ProfilePictureUploader({
  name,
  currentAvatarUrl,
  disabled = false,
  onSelectDataUrl,
  onRemove,
  compact = false,
}: ProfilePictureUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setProcessing(true);
    try {
      const processed = await processProfileImageFile(file);
      await onSelectDataUrl(processed);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className={`flex ${compact ? 'items-center gap-4' : 'flex-col sm:flex-row sm:items-center gap-5'}`}>
        <div className="relative inline-block shrink-0">
          <UserAvatar
            name={name || 'AgriBridge User'}
            avatarUrl={currentAvatarUrl}
            size={compact ? 'lg' : 'xl'}
          />
          <button
            type="button"
            disabled={disabled || processing}
            onClick={() => inputRef.current?.click()}
            aria-label="Choose profile picture"
            className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#15803D] text-white flex items-center justify-center border-2 border-white hover:bg-[#166534] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || processing}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D4DDD0] bg-white text-[#111C16] hover:bg-[#F2F5EF] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {processing
                ? 'Processing...'
                : currentAvatarUrl
                  ? 'Change Photo'
                  : 'Upload Photo'}
            </button>

            {currentAvatarUrl && onRemove && (
              <button
                type="button"
                disabled={disabled || processing}
                onClick={() => {
                  setError(null);
                  void onRemove();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E5D3D0] text-[#991B1B] hover:bg-[#FEF2F2] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>

          <p className="text-xs text-[#4A5D52]">
            JPG, PNG, or WebP up to 5 MB. Cropped automatically to a clear square portrait.
          </p>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="sr-only"
      />

      {error && (
        <p role="alert" className="text-xs font-medium text-[#B91C1C]">
          {error}
        </p>
      )}
    </div>
  );
}
