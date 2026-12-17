import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { localAvatarRef, useOfficeStore } from '../../store/useOfficeStore.ts';

const BASE_CAMERA_OFFSET = new THREE.Vector3(0, 13.5, 11.5);

export function FollowCamera() {
  const { camera } = useThree();

  const smoothTargetRef = useRef(new THREE.Vector3(0, 0.6, 5.8));
  const desiredTargetRef = useRef(new THREE.Vector3());
  const smoothZoomRef = useRef(1.0);
  const desiredPosRef = useRef(new THREE.Vector3());

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const factor = 1 - Math.exp(-7 * delta);
    const cameraZoom = useOfficeStore.getState().cameraZoom;

    smoothZoomRef.current = THREE.MathUtils.lerp(smoothZoomRef.current, cameraZoom, factor);

    desiredTargetRef.current.set(
      localAvatarRef.x,
      localAvatarRef.y + 0.6,
      localAvatarRef.z,
    );
    smoothTargetRef.current.lerp(desiredTargetRef.current, factor);

    desiredPosRef.current
      .copy(BASE_CAMERA_OFFSET)
      .multiplyScalar(smoothZoomRef.current)
      .add(smoothTargetRef.current);

    camera.position.lerp(desiredPosRef.current, factor);
    camera.lookAt(smoothTargetRef.current);
  });

  return null;
}
