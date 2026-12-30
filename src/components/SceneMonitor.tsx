import React, { useMemo } from 'react';
import type { GraphicsConfig, SceneItem, TransitionType } from '../types/studio';
import { BroadcastMonitor } from './BroadcastMonitor';

interface SceneMonitorFrameProps {
  scene: SceneItem;
  graphics: GraphicsConfig;
  cameraStreams: Record<string, MediaStream>;
  fallbackStream: MediaStream | null;
  mirrorCamera: boolean;
  isRecording?: boolean;
  label?: 'PREVIEW' | 'PROGRAM';
  compact?: boolean;
}

const SceneMonitorFrame: React.FC<SceneMonitorFrameProps> = ({
  scene,
  graphics,
  cameraStreams,
  fallbackStream,
  mirrorCamera,
  isRecording = false,
  label,
  compact = false,
}) => {
  const effectiveGraphics: GraphicsConfig = useMemo(() => {
    if (!scene.graphicsVisibility) return graphics;
    return {
      ...graphics,
      visibility: {
        ...graphics.visibility,
        ...scene.graphicsVisibility,
      },
    };
  }, [graphics, scene.graphicsVisibility]);

  const cameraLayer = scene.layers?.find((l) => l.kind === 'camera');
  const activeCamId = cameraLayer?.cameraSourceId || scene.cameraSourceId || 'cam-main';
  const sceneStream = cameraStreams[activeCamId] || (activeCamId === 'cam-main' ? fallbackStream : null);
  const showCam = cameraLayer ? cameraLayer.visible : scene.showCamera;

  const extraMediaLayers = (scene.layers || []).filter(
    (l) => l.visible && (l.kind === 'image' || l.kind === 'video') && l.sourceUrl
  );

  const effectiveScene: SceneItem = useMemo(
    () => ({
      ...scene,
      showCamera: showCam,
    }),
    [scene, showCam]
  );

  return (
    <div className="relative h-full w-full">
      <BroadcastMonitor
        scene={effectiveScene}
        graphics={effectiveGraphics}
        mediaStream={sceneStream}
        mirrorCamera={mirrorCamera}
        isRecording={isRecording}
        label={label}
        compact={compact}
      />

      {/* Additional Composed Image / Video Layers from Scene Composer */}
      {extraMediaLayers.map((layer) => (
        <div
          key={layer.id}
          style={{
            left: `${layer.x}%`,
            top: `${layer.y}%`,
            width: `${layer.width}%`,
            height: `${layer.height}%`,
            opacity: layer.opacity / 100,
            zIndex: Math.min(18, 5 + layer.zIndex),
          }}
          className="pointer-events-none absolute overflow-hidden rounded border border-white/20 shadow-lg"
        >
          {layer.kind === 'video' ? (
            <video
              src={layer.sourceUrl}
              autoPlay
              loop
              muted
              playsInline
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src={layer.sourceUrl}
              alt={layer.label}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          )}
        </div>
      ))}
    </div>
  );
};

interface SceneMonitorProps {
  scene: SceneItem;
  outgoingScene?: SceneItem | null;
  transitionType?: TransitionType;
  transitionDurationSec?: number;
  isTransitioning?: boolean;
  graphics: GraphicsConfig;
  cameraStreams: Record<string, MediaStream>;
  fallbackStream: MediaStream | null;
  mirrorCamera: boolean;
  isRecording?: boolean;
  label?: 'PREVIEW' | 'PROGRAM';
  compact?: boolean;
  className?: string;
}

export const SceneMonitor: React.FC<SceneMonitorProps> = ({
  scene,
  outgoingScene = null,
  transitionType = 'cut',
  transitionDurationSec = 0.6,
  isTransitioning = false,
  graphics,
  cameraStreams,
  fallbackStream,
  mirrorCamera,
  isRecording = false,
  label,
  compact = false,
  className = '',
}) => {
  const trClass =
    transitionType === 'fade'
      ? 'scene-tr-fade'
      : transitionType === 'dissolve'
        ? 'scene-tr-dissolve'
        : transitionType === 'slide-left'
          ? 'scene-tr-slide-left'
          : transitionType === 'slide-right'
            ? 'scene-tr-slide-right'
            : '';

  const showDual = Boolean(isTransitioning && outgoingScene && transitionType !== 'cut');

  return (
    <div className={`relative aspect-video w-full overflow-hidden rounded-lg bg-[#070B14] ${className}`}>
      {showDual && outgoingScene && (
        <div className="absolute inset-0 z-0">
          <SceneMonitorFrame
            scene={outgoingScene}
            graphics={graphics}
            cameraStreams={cameraStreams}
            fallbackStream={fallbackStream}
            mirrorCamera={mirrorCamera}
            compact={compact}
          />
        </div>
      )}

      <div
        key={`${scene.id}-${showDual ? 'in' : 'static'}`}
        className={`relative z-10 h-full w-full ${showDual ? trClass : ''}`}
        style={showDual ? { animationDuration: `${transitionDurationSec}s` } : undefined}
      >
        <SceneMonitorFrame
          scene={scene}
          graphics={graphics}
          cameraStreams={cameraStreams}
          fallbackStream={fallbackStream}
          mirrorCamera={mirrorCamera}
          isRecording={isRecording}
          label={label}
          compact={compact}
        />
      </div>
    </div>
  );
};
