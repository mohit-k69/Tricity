import {CarFront} from 'lucide-react';
import {useState} from 'react';

/** Car photo, or the grey placeholder when there is no image or it fails to load. */
export function CarImage({
  src,
  alt,
  className = '',
}: {
  src: string | null;
  alt: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src !== null && src !== '' && failedSrc !== src;

  return (
    <div className={`relative overflow-hidden bg-surface-placeholder ${className}`}>
      {showImage ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div role="img" aria-label={alt} className="flex h-full w-full items-center justify-center">
          <CarFront
            className="h-1/3 max-h-10 w-1/3 max-w-10 text-ink-placeholder"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </div>
      )}
    </div>
  );
}
