import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { localAvatarRef, useOfficeStore } from '../../store/useOfficeStore.ts';

const TPP_CAMERA_OFFSET = new THREE.Vector3(0, 13.5, 11.5);

export function FollowCamera() {
  const { camera } = useThree();

  const smoothTargetRef = useRef(new THREE.Vector3(0, 0.6, 5.8));
  const desiredTargetRef = useRef(new THREE.Vector3());
  const smoothZoomRef = useRef(1.0);
  const desiredPosRef = useRef(new THREE.Vector3());
  const bobPhaseRef = useRef(0);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const factor = 1 - Math.exp(-10 * delta);
    const state = useOfficeStore.getState();
    const { cameraMode, cameraZoom, seatedChairId } = state;

    smoothZoomRef.current = THREE.MathUtils.lerp(
      smoothZoomRef.current,
      cameraZoom,
      factor,
    );

    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov =
        cameraMode === 'fpp'
          ? THREE.MathUtils.clamp(72 * smoothZoomRef.current, 56, 86)
          : 40;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, factor);
        camera.updateProjectionMatrix();
      }
    }

    if (cameraMode === 'fpp') {
      const baseEye = seatedChairId ? 1.24 : 1.52;
      if (localAvatarRef.isMoving && !seatedChairId) {
        bobPhaseRef.current += delta * 11;
      } else {
        bobPhaseRef.current = 0;
      }
      const bobOffset =
        localAvatarRef.isMoving && !seatedChairId
          ? Math.sin(bobPhaseRef.current) * 0.028
          : 0;

      const eyeFactor = 1 - Math.exp(-12 * delta);
      localAvatarRef.eyeHeight = THREE.MathUtils.lerp(
        localAvatarRef.eyeHeight,
        baseEye + bobOffset,
        eyeFactor,
      );

      camera.position.set(
        localAvatarRef.x,
        localAvatarRef.eyeHeight,
        localAvatarRef.z,
      );

      const yaw = localAvatarRef.lookYaw;
      const pitch = localAvatarRef.lookPitch;
      const cosPitch = Math.cos(pitch);
      const lookX = Math.sin(yaw) * cosPitch;
      const lookY = Math.sin(pitch);
      const lookZ = Math.cos(yaw) * cosPitch;

      camera.lookAt(
        localAvatarRef.x + lookX,
        localAvatarRef.eyeHeight + lookY,
        localAvatarRef.z + lookZ,
      );
      return;
    }

    // Smooth 3rd-Person / Isometric Follow Camera
    const tppFactor = 1 - Math.exp(-7 * delta);
    desiredTargetRef.current.set(
      localAvatarRef.x,
      localAvatarRef.y + 0.6,
      localAvatarRef.z,
    );
    smoothTargetRef.current.lerp(desiredTargetRef.current, tppFactor);

    desiredPosRef.current
      .copy(TPP_CAMERA_OFFSET)
      .multiplyScalar(smoothZoomRef.current)
      .add(smoothTargetRef.current);

    camera.position.lerp(desiredPosRef.current, tppFactor);
    camera.lookAt(smoothTargetRef.current);
  });

  return null;
}
