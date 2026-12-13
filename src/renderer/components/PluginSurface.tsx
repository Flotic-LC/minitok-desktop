import { useRef, useEffect, useCallback } from 'react';

interface PluginSurfaceProps {
  pluginId: string;
  src: string;
  className?: string;
  onMessage?: (data: unknown) => void;
}

export function PluginSurface({ pluginId, src, className, onMessage }: PluginSurfaceProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const handleMessage = useCallback(
    (event: MessageEvent) => {
      if (event.data?.source !== `plugin-${pluginId}`) return;
      onMessage?.(event.data.payload);
    },
    [pluginId, onMessage],
  );

  useEffect(() => {
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [handleMessage]);

  const postToPlugin = useCallback(
    (data: unknown) => {
      iframeRef.current?.contentWindow?.postMessage(
        { source: 'host', target: pluginId, payload: data },
        '*',
      );
    },
    [pluginId],
  );

  useEffect(() => {
    const cleanup = window.minitok?.plugins?.runCommand?.(pluginId, 'ready').catch(() => {});
    return () => {
      void cleanup;
    };
  }, [pluginId]);

  return (
    <iframe
      ref={iframeRef}
      src={src}
      sandbox="allow-scripts allow-same-origin allow-forms"
      className={className ?? 'h-full w-full border-0'}
      title={`Plugin: ${pluginId}`}
    />
  );
}
