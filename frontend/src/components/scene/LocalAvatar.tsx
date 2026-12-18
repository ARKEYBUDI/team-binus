import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AVATAR_RADIUS,
  AVATAR_SPEED,
  getActiveColliders,
  MEETING_CHAIRS,
  SPAWN_POSITION,
} from '../../config/officeLayout.ts';
import { useKeyboardControls } from '../../hooks/useKeyboardControls.ts';
import { localAvatarRef, useOfficeStore } from '../../store/useOfficeStore.ts';
import {
  detectRoomAtPosition,
  findNearestProximityPrompt,
  resolveAvatarMovement,
} from '../../utils/collision.ts';
import { AvatarMesh } from './AvatarMesh.tsx';

function normalizeAngleDelta(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function LocalAvatar() {
  const keysRef = useKeyboardControls();
  const isAuthenticated = useOfficeStore((state) => state.isAuthenticated);
  const fullName = useOfficeStore((state) => state.profile?.full_name ?? 'You');
  const avatarColor = useOfficeStore((state) => state.profile?.avatar_color ?? '#3F7D58');
  const seatedChairId = useOfficeStore((state) => state.seatedChairId);
  const cameraMode = useOfficeStore((state) => state.cameraMode);
  const prevSeatedChairRef = useRef<string | null>(null);

  const rootRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);

  const positionRef = useRef({
    x: SPAWN_POSITION[0],
    y: SPAWN_POSITION[1],
    z: SPAWN_POSITION[2],
    rotationY: Math.PI,
    stridePhase: 0,
  });

  useLayoutEffect(() => {
    if (rootRef.current) {
      rootRef.current.position.set(
        positionRef.current.x,
        positionRef.current.y,
        positionRef.current.z,
      );
      rootRef.current.rotation.y = positionRef.current.rotationY;
    }
  }, []);

  // Handle E-key proximity interaction
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyE' || event.repeat) {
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

      const state = useOfficeStore.getState();
      if (!state.isAuthenticated || state.activeModal !== null) {
        return;
      }
      const prompt = state.proximityPrompt;
      if (!prompt) {
        return;
      }

      if (prompt.kind === 'dokumen') {
        state.setActiveModal('dokumen');
      } else if (prompt.kind === 'robotik') {
        state.setActiveSidePanel('robotik');
      } else if (prompt.kind === 'software') {
        state.setActiveSidePanel('software');
      } else if (prompt.kind === 'admin_desk') {
        state.setActiveModal('admin_desk');
      } else if (prompt.kind === 'member_desk_1') {
        state.setActiveModal('member_desk_1');
      } else if (prompt.kind === 'member_desk_2') {
        state.setActiveModal('member_desk_2');
      } else if (prompt.kind === 'room_door_locked' && prompt.roomSlot) {
        state.openRoomUnlockModal(prompt.roomSlot);
      } else if (prompt.kind === 'meeting_chair_sit' && prompt.seatId) {
        state.sitOnChair(prompt.seatId);
      } else if (prompt.kind === 'meeting_chair_stand') {
        state.standUpFromChair();
      } else if (prompt.kind === 'gallery_frame' && prompt.profile) {
        state.openGalleryProfileModal(prompt.profile);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const keys = keysRef.current;
    const store = useOfficeStore.getState();

    const inputForward = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
    const inputRight = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const isMoving =
      isAuthenticated && store.activeModal === null && (inputForward !== 0 || inputRight !== 0);

    const pos = positionRef.current;
    const isAdmin = store.profile?.role === 'admin';
    const currentDetected = detectRoomAtPosition(pos.x, pos.z);

    // Immediately relocate non-admin outside private offices if access is revoked or locked
    if (
      !isAdmin &&
      (currentDetected === 'admin_room' ||
        currentDetected === 'member_room_1' ||
        currentDetected === 'member_room_2') &&
      !store.unlockedRooms[currentDetected]
    ) {
      pos.x = 0;
      pos.y = 0;
      pos.z = 13.0;
      pos.stridePhase = 0;
    }

    let activeSeatId = store.seatedChairId;
    if (prevSeatedChairRef.current !== null && activeSeatId === null) {
      const prevChair = MEETING_CHAIRS.find((c) => c.id === prevSeatedChairRef.current);
      if (prevChair) {
        pos.x = prevChair.standUpPosition[0];
        pos.z = prevChair.standUpPosition[2];
      }
    }

    if (activeSeatId !== null && isMoving) {
      const chair = MEETING_CHAIRS.find((c) => c.id === activeSeatId);
      if (chair) {
        pos.x = chair.standUpPosition[0];
        pos.z = chair.standUpPosition[2];
      }
      store.standUpFromChair();
      activeSeatId = null;
    }

    const justSatOnChair =
      prevSeatedChairRef.current !== activeSeatId && activeSeatId !== null;
    prevSeatedChairRef.current = activeSeatId;

    const activeChair =
      activeSeatId !== null
        ? MEETING_CHAIRS.find((c) => c.id === activeSeatId) ?? null
        : null;
    if (justSatOnChair && activeChair) {
      localAvatarRef.lookYaw = activeChair.rotationY;
      localAvatarRef.lookPitch = -0.05;
    }

    const effectiveMoving = isMoving && activeChair === null;
    const isFpp = store.cameraMode === 'fpp';

    if (activeChair) {
      const seatFactor = 1 - Math.exp(-14 * delta);
      pos.x = THREE.MathUtils.lerp(pos.x, activeChair.seatPosition[0], seatFactor);
      pos.z = THREE.MathUtils.lerp(pos.z, activeChair.seatPosition[2], seatFactor);
      const targetYaw = isFpp ? localAvatarRef.lookYaw : activeChair.rotationY;
      const yawDelta = normalizeAngleDelta(pos.rotationY, targetYaw);
      pos.rotationY += yawDelta * seatFactor;
      pos.stridePhase = 0;
    } else if (effectiveMoving) {
      let rawMoveX = 0;
      let rawMoveZ = 0;
      if (isFpp) {
        const yaw = localAvatarRef.lookYaw;
        const forwardX = Math.sin(yaw);
        const forwardZ = Math.cos(yaw);
        const rightX = -Math.cos(yaw);
        const rightZ = Math.sin(yaw);
        rawMoveX = forwardX * inputForward + rightX * inputRight;
        rawMoveZ = forwardZ * inputForward + rightZ * inputRight;
      } else {
        rawMoveX = inputRight;
        rawMoveZ = -inputForward;
      }

      const length = Math.hypot(rawMoveX, rawMoveZ);
      if (length > 0.0001) {
        const nx = rawMoveX / length;
        const nz = rawMoveZ / length;

        const targetX = pos.x + nx * AVATAR_SPEED * delta;
        const targetZ = pos.z + nz * AVATAR_SPEED * delta;

        const activeColliders = getActiveColliders(store.unlockedRooms, isAdmin);
        const resolved = resolveAvatarMovement(
          pos.x,
          pos.z,
          targetX,
          targetZ,
          AVATAR_RADIUS,
          activeColliders,
        );

        pos.x = resolved.x;
        pos.z = resolved.z;

        if (isFpp) {
          pos.rotationY = localAvatarRef.lookYaw;
        } else {
          const targetYaw = Math.atan2(nx, nz);
          const angleDelta = normalizeAngleDelta(pos.rotationY, targetYaw);
          pos.rotationY += angleDelta * Math.min(1, 12 * delta);
        }
        pos.stridePhase += delta * 11;
      }
    } else {
      pos.stridePhase = 0;
      if (isFpp) {
        pos.rotationY = localAvatarRef.lookYaw;
      }
    }

    localAvatarRef.x = pos.x;
    localAvatarRef.y = pos.y;
    localAvatarRef.z = pos.z;
    localAvatarRef.rotationY = pos.rotationY;
    localAvatarRef.isMoving = effectiveMoving;
    localAvatarRef.seatId = activeSeatId;

    if (rootRef.current) {
      rootRef.current.position.set(pos.x, pos.y, pos.z);
      rootRef.current.rotation.y = pos.rotationY;
    }

    const swing = effectiveMoving ? Math.sin(pos.stridePhase) * 0.45 : 0;
    const targetLeftLeg = activeChair ? -1.35 : swing;
    const targetRightLeg = activeChair ? -1.35 : -swing;
    const targetLeftArm = activeChair ? -0.55 : -swing * 0.75;
    const targetRightArm = activeChair ? -0.55 : swing * 0.75;

    const lerpRate = Math.min(1, 16 * delta);
    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = THREE.MathUtils.lerp(
        leftLegRef.current.rotation.x,
        targetLeftLeg,
        lerpRate,
      );
      rightLegRef.current.rotation.x = THREE.MathUtils.lerp(
        rightLegRef.current.rotation.x,
        targetRightLeg,
        lerpRate,
      );
    }
    if (leftArmRef.current && rightArmRef.current) {
      leftArmRef.current.rotation.x = THREE.MathUtils.lerp(
        leftArmRef.current.rotation.x,
        targetLeftArm,
        lerpRate,
      );
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(
        rightArmRef.current.rotation.x,
        targetRightArm,
        lerpRate,
      );
    }

    const detectedRoom = activeChair ? 'meeting' : detectRoomAtPosition(pos.x, pos.z);
    store.setCurrentRoom(detectedRoom);

    const occupiedSeatIds = new Set<string>();
    const remotes = store.remotePlayers;
    for (const key in remotes) {
      const sid = remotes[key]?.seatId;
      if (sid) {
        occupiedSeatIds.add(sid);
      }
    }

    const prompt = findNearestProximityPrompt(
      pos.x,
      pos.z,
      detectedRoom,
      store.galleryProfiles,
      store.profile,
      store.unlockedRooms,
      activeSeatId,
      occupiedSeatIds,
    );
    store.setProximityPrompt(prompt);
  });

  return (
    <group ref={rootRef}>
      {cameraMode === 'tpp' && (
        <AvatarMesh
          name={fullName}
          color={avatarColor}
          isLocal
          isSitting={seatedChairId !== null}
          leftLegRef={leftLegRef}
          rightLegRef={rightLegRef}
          leftArmRef={leftArmRef}
          rightArmRef={rightArmRef}
        />
      )}
    </group>
  );
}
