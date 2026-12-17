import { useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { useOfficeStore } from '../../store/useOfficeStore.ts';
import { FollowCamera } from './FollowCamera.tsx';
import { LocalAvatar } from './LocalAvatar.tsx';
import { OfficeArchitecture } from './OfficeArchitecture.tsx';
import { OfficeLighting } from './OfficeLighting.tsx';
import { DocumentProps } from './props/DocumentProps.tsx';
import { GalleryProps } from './props/GalleryProps.tsx';
import { LobbyProps } from './props/LobbyProps.tsx';
import { MeetingProps } from './props/MeetingProps.tsx';
import { RoboticsLabProps } from './props/RoboticsLabProps.tsx';
import { SoftwareLabProps } from './props/SoftwareLabProps.tsx';
import { WorkspaceWingProps } from './props/WorkspaceWingProps.tsx';
import { RemoteAvatars } from './RemoteAvatars.tsx';
import { RoomFloorLabels } from './RoomFloorLabels.tsx';

export function OfficeCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const adjustCameraZoom = useOfficeStore((state) => state.adjustCameraZoom);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY > 0 ? 0.08 : -0.08;
      adjustCameraZoom(delta);
    };

    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', handleWheel);
    };
  }, [adjustCameraZoom]);

  return (
    <div ref={containerRef} className="h-full w-full select-none">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: 40, near: 1, far: 120, position: [0, 14.1, 17.3] }}
      >
        <OfficeLighting />
        <OfficeArchitecture />
        <RoomFloorLabels />
        <LobbyProps />
        <MeetingProps />
        <DocumentProps />
        <RoboticsLabProps />
        <SoftwareLabProps />
        <GalleryProps />
        <WorkspaceWingProps />
        <LocalAvatar />
        <RemoteAvatars />
        <FollowCamera />
      </Canvas>
    </div>
  );
}
