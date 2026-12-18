import { useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { localAvatarRef, useOfficeStore } from '../../store/useOfficeStore.ts';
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

function clampPitch(value: number): number {
  return Math.max(-0.82, Math.min(0.72, value));
}

export function OfficeCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });

  const adjustCameraZoom = useOfficeStore((state) => state.adjustCameraZoom);
  const cameraMode = useOfficeStore((state) => state.cameraMode);
  const activeModal = useOfficeStore((state) => state.activeModal);
  const isAuthenticated = useOfficeStore((state) => state.isAuthenticated);
  const setPointerLocked = useOfficeStore((state) => state.setPointerLocked);
  const toggleCameraMode = useOfficeStore((state) => state.toggleCameraMode);

  // Wheel zoom + FPP drag-to-look + Pointer Lock look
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

    const canLookFpp = () => {
      const s = useOfficeStore.getState();
      return s.isAuthenticated && s.activeModal === null && s.cameraMode === 'fpp';
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (!canLookFpp()) return;
      if (event.button === 0 || event.button === 2) {
        isDraggingRef.current = true;
        lastMouseRef.current = { x: event.clientX, y: event.clientY };
      }
    };

    const handleMouseMove = (event: MouseEvent) => {
      if (!canLookFpp()) {
        isDraggingRef.current = false;
        return;
      }

      if (document.pointerLockElement === element) {
        localAvatarRef.lookYaw -= event.movementX * 0.0024;
        localAvatarRef.lookPitch = clampPitch(
          localAvatarRef.lookPitch - event.movementY * 0.0024,
        );
        return;
      }

      if (isDraggingRef.current) {
        const dx = event.clientX - lastMouseRef.current.x;
        const dy = event.clientY - lastMouseRef.current.y;
        lastMouseRef.current = { x: event.clientX, y: event.clientY };
        localAvatarRef.lookYaw -= dx * 0.0045;
        localAvatarRef.lookPitch = clampPitch(localAvatarRef.lookPitch - dy * 0.0038);
      }
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
    };

    const handleDoubleClick = () => {
      if (!canLookFpp()) return;
      if (document.pointerLockElement !== element) {
        element.requestPointerLock?.();
      }
    };

    const handlePointerLockChange = () => {
      const locked = document.pointerLockElement === element;
      setPointerLocked(locked);
      if (!locked) {
        isDraggingRef.current = false;
      }
    };

    element.addEventListener('wheel', handleWheel, { passive: false });
    element.addEventListener('mousedown', handleMouseDown);
    element.addEventListener('dblclick', handleDoubleClick);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);
    document.addEventListener('pointerlockchange', handlePointerLockChange);

    return () => {
      element.removeEventListener('wheel', handleWheel);
      element.removeEventListener('mousedown', handleMouseDown);
      element.removeEventListener('dblclick', handleDoubleClick);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
    };
  }, [adjustCameraZoom, setPointerLocked]);

  // Automatically release Pointer Lock when opening a modal or switching to TPP
  useEffect(() => {
    if ((!isAuthenticated || activeModal !== null || cameraMode !== 'fpp') &&
      document.pointerLockElement
    ) {
      document.exitPointerLock?.();
    }
  }, [isAuthenticated, activeModal, cameraMode]);

  // Keyboard shortcut: Q to switch FPP / TPP camera
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyQ' || event.repeat) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const s = useOfficeStore.getState();
      if (!s.isAuthenticated || s.activeModal !== null) {
        return;
      }
      if (s.cameraMode === 'tpp') {
        localAvatarRef.lookYaw = localAvatarRef.rotationY;
        localAvatarRef.lookPitch = -0.04;
      }
      toggleCameraMode();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleCameraMode]);

  return (
    <div
      ref={containerRef}
      className={`h-full w-full select-none ${
        cameraMode === 'fpp' ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: 72, near: 0.08, far: 120, position: [0, 1.52, 5.8] }}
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
