import { useState } from 'react';
import { GraduationCap } from 'lucide-react';

interface SchoolImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function SchoolImage({ src, alt, className = '' }: SchoolImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-blue-900 to-teal-800 text-white p-4 text-center ${className}`}
      >
        <GraduationCap className="w-8 h-8 mb-2 opacity-80" aria-hidden="true" />
        <span className="text-sm font-medium opacity-90">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
