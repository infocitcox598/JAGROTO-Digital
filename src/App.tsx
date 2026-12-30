import React, { useMemo } from 'react';
import { StudioProvider, useStudio } from './context/StudioContext';
import { LiveStreamingProvider } from './context/LiveStreamingContext';
import { StudioLayout } from './layouts/StudioLayout';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { LiveStudioPage } from './features/studio/LiveStudioPage';
import { CameraPage } from './features/camera/CameraPage';
import { RemoteGuestPage } from './features/camera/RemoteGuestPage';
import { GraphicsStudioPage } from './features/graphics/GraphicsStudioPage';
import { MediaLibraryPage } from './features/media/MediaLibraryPage';
import { AudioMixerPage } from './features/audio/AudioMixerPage';
import { ChromaKeyPage } from './features/chroma/ChromaKeyPage';
import { StreamingSetupPage } from './features/streaming/StreamingSetupPage';
import { RecordingPage } from './features/recording/RecordingPage';
import { SettingsPage } from './features/settings/SettingsPage';

const StudioRouter: React.FC = () => {
  const { activePage } = useStudio();

  switch (activePage) {
    case 'dashboard':
      return <DashboardPage />;
    case 'studio':
      return <LiveStudioPage />;
    case 'camera':
      return <CameraPage />;
    case 'graphics':
      return <GraphicsStudioPage />;
    case 'media':
      return <MediaLibraryPage />;
    case 'audio':
      return <AudioMixerPage />;
    case 'chroma':
      return <ChromaKeyPage />;
    case 'streaming':
      return <StreamingSetupPage />;
    case 'recording':
      return <RecordingPage />;
    case 'settings':
      return <SettingsPage />;
  }
};

export default function App() {
  const guestRoomId = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('guest-cam')?.trim() || '';
    return id || null;
  }, []);

  if (guestRoomId) {
    return <RemoteGuestPage roomId={guestRoomId} />;
  }

  return (
    <StudioProvider>
      <LiveStreamingProvider>
        <StudioLayout>
          <StudioRouter />
        </StudioLayout>
      </LiveStreamingProvider>
    </StudioProvider>
  );
}
