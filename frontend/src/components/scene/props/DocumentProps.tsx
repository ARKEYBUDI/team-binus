import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

function createTerminalScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#202024';
    ctx.fillRect(16, 16, 480, 44);
    ctx.fillStyle = '#529970';
    ctx.fillRect(28, 30, 16, 16);

    ctx.fillStyle = '#F4F4F5';
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText('DOCUMENT & STORAGE HUB', 56, 44);

    const rows = ['GITHUB REPOS', 'GOOGLE DRIVE', 'SUPABASE STORAGE'];
    rows.forEach((label, index) => {
      const y = 78 + index * 60;
      ctx.fillStyle = '#202024';
      ctx.fillRect(16, y, 480, 46);
      ctx.fillStyle = '#3F7D58';
      ctx.fillRect(16, y, 6, 46);
      ctx.fillStyle = '#D4D4D8';
      ctx.font = '500 15px Inter, system-ui, sans-serif';
      ctx.fillText(label, 36, y + 28);
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function ArchiveRack({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.0, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.5, 2.0, 0.58]} />
        <meshStandardMaterial color="#25252B" roughness={0.68} />
      </mesh>
      {[0.36, 0.86, 1.36, 1.78].map((y) => (
        <mesh key={y} position={[0, y, 0.31]}>
          <boxGeometry args={[2.2, 0.04, 0.04]} />
          <meshStandardMaterial color="#529970" roughness={0.45} />
        </mesh>
      ))}
    </group>
  );
}

function FilingCabinet({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.64, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.78, 1.28, 0.95]} />
        <meshStandardMaterial color="#2E2E34" roughness={0.6} metalness={0.2} />
      </mesh>
      {[0.26, 0.64, 1.02].map((y) => (
        <group key={y}>
          <mesh position={[-0.405, y, 0]}>
            <boxGeometry args={[0.02, 0.3, 0.82]} />
            <meshStandardMaterial color="#3A3A42" roughness={0.55} />
          </mesh>
          <mesh position={[-0.43, y + 0.04, 0]}>
            <boxGeometry args={[0.03, 0.03, 0.24]} />
            <meshStandardMaterial color="#A1A1AA" metalness={0.5} roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function DocumentProps() {
  const screenTexture = useMemo(() => createTerminalScreenTexture(), []);

  useEffect(() => {
    return () => {
      screenTexture.dispose();
    };
  }, [screenTexture]);

  return (
    <group>
      {/* North partition archive racks (flanking the north doorway) */}
      <ArchiveRack position={[9.0, 0, 2.1]} />
      <ArchiveRack position={[15.1, 0, 2.1]} />

      {/* East wall filing cabinets */}
      <FilingCabinet position={[17.35, 0, 4.7]} />
      <FilingCabinet position={[17.35, 0, 6.3]} />
      <FilingCabinet position={[17.35, 0, 7.9]} />

      {/* Archive Terminal Desk */}
      <group position={[11.8, 0, 6.2]}>
        <mesh position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.45, 1.54, 40]} />
          <meshBasicMaterial
            color="#529970"
            transparent
            opacity={0.5}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
            polygonOffsetUnits={-2}
          />
        </mesh>

        <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.85, 0.08, 0.94]} />
          <meshStandardMaterial color="#9C7E5E" roughness={0.62} />
        </mesh>
        <mesh position={[-0.8, 0.36, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.08, 0.72, 0.76]} />
          <meshStandardMaterial color="#232328" roughness={0.6} />
        </mesh>
        <mesh position={[0.8, 0.36, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.08, 0.72, 0.76]} />
          <meshStandardMaterial color="#232328" roughness={0.6} />
        </mesh>

        <mesh position={[0, 0.88, -0.22]} castShadow>
          <boxGeometry args={[0.14, 0.2, 0.12]} />
          <meshStandardMaterial color="#27272A" metalness={0.3} roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.15, -0.2]} castShadow>
          <boxGeometry args={[1.12, 0.64, 0.05]} />
          <meshStandardMaterial color="#1E1E24" roughness={0.45} />
        </mesh>
        <mesh position={[0, 1.15, -0.168]}>
          <planeGeometry args={[1.04, 0.56]} />
          <meshBasicMaterial map={screenTexture} />
        </mesh>

        <mesh position={[0, 0.79, 0.14]} castShadow>
          <boxGeometry args={[0.48, 0.02, 0.16]} />
          <meshStandardMaterial color="#27272A" roughness={0.6} />
        </mesh>

        {/* Desk chair */}
        <group position={[0, 0, 0.78]}>
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.04, 0.4, 8]} />
            <meshStandardMaterial color="#27272A" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.45, 0]} castShadow>
            <boxGeometry args={[0.5, 0.08, 0.48]} />
            <meshStandardMaterial color="#2E2E34" roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.74, 0.21]} castShadow>
            <boxGeometry args={[0.46, 0.48, 0.07]} />
            <meshStandardMaterial color="#529970" roughness={0.75} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
