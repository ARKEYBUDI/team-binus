import { useEffect } from 'react';
import { OfficeHud } from './components/hud/OfficeHud.tsx';
import { AdminDeskModal } from './components/overlays/AdminDeskModal.tsx';
import { AdminPanelModal } from './components/overlays/AdminPanelModal.tsx';
import { DocumentHubModal } from './components/overlays/DocumentHubModal.tsx';
import { GalleryProfileModal } from './components/overlays/GalleryProfileModal.tsx';
import { LabModulePanel } from './components/overlays/LabModulePanel.tsx';
import { LoginScreen } from './components/overlays/LoginScreen.tsx';
import { MeetingPanel } from './components/overlays/MeetingPanel.tsx';
import { MemberDeskModal } from './components/overlays/MemberDeskModal.tsx';
import { RoomUnlockModal } from './components/overlays/RoomUnlockModal.tsx';
import { OfficeCanvas } from './components/scene/OfficeCanvas.tsx';
import { SceneErrorBoundary } from './components/scene/SceneErrorBoundary.tsx';
import { useMeetingVoice } from './hooks/useMeetingVoice.ts';
import { useMultiplayerSocket } from './hooks/useMultiplayerSocket.ts';
import { authApi, galleryApi, tasksApi } from './services/api.ts';
import { useOfficeStore } from './store/useOfficeStore.ts';

export function App() {
  useMultiplayerSocket();
  useMeetingVoice();

  const isAuthenticated = useOfficeStore((state) => state.isAuthenticated);
  const authInitialized = useOfficeStore((state) => state.authInitialized);
  const accessToken = useOfficeStore((state) => state.accessToken);
  const updateOwnProfile = useOfficeStore((state) => state.updateOwnProfile);
  const markAuthInitialized = useOfficeStore((state) => state.markAuthInitialized);
  const setGalleryProfiles = useOfficeStore((state) => state.setGalleryProfiles);
  const setDeskTasks = useOfficeStore((state) => state.setDeskTasks);
  const logout = useOfficeStore((state) => state.logout);

  // Verify persisted session token on mount
  useEffect(() => {
    if (!accessToken) {
      markAuthInitialized();
      return;
    }
    let cancelled = false;
    authApi
      .me()
      .then((freshProfile) => {
        if (!cancelled) {
          updateOwnProfile(freshProfile);
          markAuthInitialized();
        }
      })
      .catch(() => {
        if (!cancelled) {
          logout();
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load team portrait profiles and desk tasks once authenticated
  useEffect(() => {
    if (!isAuthenticated || !authInitialized) {
      return;
    }
    let cancelled = false;
    galleryApi
      .listProfiles()
      .then((profiles) => {
        if (!cancelled) {
          setGalleryProfiles(profiles);
        }
      })
      .catch(() => {
        // Ignore non-fatal gallery fetch failure on startup
      });
    tasksApi
      .list()
      .then((tasks) => {
        if (!cancelled) {
          setDeskTasks(tasks);
        }
      })
      .catch(() => {
        // Ignore if desk_tasks migration hasn't been pushed yet
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, authInitialized, setGalleryProfiles, setDeskTasks]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#141417]">
      <SceneErrorBoundary>
        <OfficeCanvas />
      </SceneErrorBoundary>
      <OfficeHud />
      <MeetingPanel />
      <LabModulePanel />
      <DocumentHubModal />
      <GalleryProfileModal />
      <AdminDeskModal />
      <MemberDeskModal />
      <RoomUnlockModal />
      <AdminPanelModal />
      {!isAuthenticated && <LoginScreen />}
    </main>
  );
}

export default App;
