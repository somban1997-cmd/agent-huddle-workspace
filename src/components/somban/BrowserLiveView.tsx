import { useEffect, useRef, useState } from "react";

/** Signed viewer URLs rotate during polling. Keep the mounted connection until an explicit reload. */
export function BrowserLiveView({
  url,
  title,
  onDisconnect,
}: {
  url: string;
  title: string;
  onDisconnect: () => void;
}) {
  const [source] = useState(url);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const origin = new URL(source).origin;
    const disconnected = (event: MessageEvent) => {
      if (
        event.origin === origin &&
        event.source === frame.current?.contentWindow &&
        event.data === "browserbase-disconnected"
      )
        onDisconnect();
    };
    window.addEventListener("message", disconnected);
    return () => window.removeEventListener("message", disconnected);
  }, [source, onDisconnect]);
  return (
    <iframe
      ref={frame}
      src={source}
      title={title || "Browser preview"}
      className="size-full border-0"
      sandbox="allow-same-origin allow-scripts allow-forms"
      allow="clipboard-read; clipboard-write"
    />
  );
}
