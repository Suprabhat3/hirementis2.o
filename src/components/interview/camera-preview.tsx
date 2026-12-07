"use client";

import { useEffect, useRef } from "react";

export function CameraPreview({ stream }: { stream: MediaStream | null }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (element) element.srcObject = stream;
    return () => { if (element) element.srcObject = null; };
  }, [stream]);

  return (
    <div className="relative isolate aspect-video overflow-hidden rounded-well bg-pine-deep text-on-dark">
      {stream ? (
        <video ref={video} muted playsInline autoPlay aria-hidden="true"
          className="absolute inset-0 size-full -scale-x-100 object-cover" width="320" height="180" />
      ) : (
        <p className="absolute inset-0 grid place-items-center px-2 text-center text-xs font-semibold text-on-dark-muted sm:text-sm">Camera off</p>
      )}
      <span className="absolute bottom-2 left-2 rounded-full bg-stage px-2 py-0.5 text-xs font-semibold">You</span>
    </div>
  );
}
