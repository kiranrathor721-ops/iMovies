import { useState } from 'react';
import { FaFilm } from 'react-icons/fa';

export default function PosterImage({ src, alt, className = '', style = {} }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`d-flex flex-column align-items-center justify-content-center bg-light text-muted ${className}`}
        style={style}
      >
        <FaFilm size={28} className="mb-2 opacity-50" />
        <span className="small px-2 text-center">{alt}</span>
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
      style={{ objectFit: 'cover', ...style }}
    />
  );
}
