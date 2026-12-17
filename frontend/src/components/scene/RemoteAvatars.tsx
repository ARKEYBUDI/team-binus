import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SPAWN_POSITION } from '../../config/officeLayout.ts';
import { remoteAvatarsRef, useOfficeStore } from '../../store/useOfficeStore.ts';
import type { RemotePlayerMeta } from '../../types/office.ts';
import { AvatarMesh } from './AvatarMesh.tsx';

function normalizeAngleDelta(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function RemoteAvatar({ player }: { player: RemotePlayerMeta }) {
  const initialTransform = remoteAvatarsRef.get(player.id);

  const rootRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);

  const stateRef = useRef({
    x: initialTransform?.x ?? SPAWN_POSITION[0],
    y: initialTransform?.y ?? SPAWN_POSITION[1],
    z: initialTransform?.z ?? SPAWN_POSITION[2],
    rotationY: initialTransform?.rotationY ?? Math.PI,
    stridePhase: 0,
  });

  useLayoutEffect(() => {
    if (rootRef.current) {
      rootRef.current.position.set(
        stateRef.current.x,
        stateRef.current.y,
        stateRef.current.z,
      );
      rootRef.current.rotation.y = stateRef.current.rotationY;
    }
  }, []);

  useFrame((_, rawDelta) => {
    const target = remoteAvatarsRef.get(player.id);
    if (!target) {
      return;
    }

    const delta = Math.min(rawDelta, 0.05);
    const factor = 1 - Math.exp(-12 * delta);
    const cur = stateRef.current;

    const remainingDist = Math.hypot(target.x - cur.x, target.z - cur.z);
    cur.x = THREE.MathUtils.lerp(cur.x, target.x, factor);
    cur.y = THREE.MathUtils.lerp(cur.y, target.y, factor);
    cur.z = THREE.MathUtils.lerp(cur.z, target.z, factor);

    const angleDelta = normalizeAngleDelta(cur.rotationY, target.rotationY);
    cur.rotationY += angleDelta * factor;

    const isSitting = Boolean(target.seatId);
    const activeMotion = !isSitting && (target.isMoving || remainingDist > 0.04);
    if (activeMotion) {
      cur.stridePhase += delta * 11;
    } else {
      cur.stridePhase = 0;
    }

    if (rootRef.current) {
      rootRef.current.position.set(cur.x, cur.y, cur.z);
      rootRef.current.rotation.y = cur.rotationY;
    }

    const swing = activeMotion ? Math.sin(cur.stridePhase) * 0.45 : 0;
    const targetLeftLeg = isSitting ? -1.35 : swing;
    const targetRightLeg = isSitting ? -1.35 : -swing;
    const targetLeftArm = isSitting ? -0.55 : -swing * 0.75;
    const targetRightArm = isSitting ? -0.55 : swing * 0.75;

    const limbLerp = Math.min(1, 16 * delta);
    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = THREE.MathUtils.lerp(
        leftLegRef.current.rotation.x,
        targetLeftLeg,
        limbLerp,
      );
      rightLegRef.current.rotation.x = THREE.MathUtils.lerp(
        rightLegRef.current.rotation.x,
        targetRightLeg,
        limbLerp,
      );
    }
    if (leftArmRef.current && rightArmRef.current) {
      leftArmRef.current.rotation.x = THREE.MathUtils.lerp(
        leftArmRef.current.rotation.x,
        targetLeftArm,
        limbLerp,
      );
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(
        rightArmRef.current.rotation.x,
        targetRightArm,
        limbLerp,
      );
    }
  });

  return (
    <group ref={rootRef}>
      <AvatarMesh
        name={player.name}
        color={player.color}
        isSitting={Boolean(player.seatId)}
        leftLegRef={leftLegRef}
        rightLegRef={rightLegRef}
        leftArmRef={leftArmRef}
        rightArmRef={rightArmRef}
      />
    </group>
  );
}

export function RemoteAvatars() {
  const remotePlayers = useOfficeStore((state) => state.remotePlayers);
  const playerList = Object.values(remotePlayers);

  return (
    <>
      {playerList.map((player) => (
        <RemoteAvatar key={player.id} player={player} />
      ))}
    </>
  );
}
