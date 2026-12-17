import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

function createCodeWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#2E2E34';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    // Title bar
    ctx.fillStyle = '#202024';
    ctx.fillRect(16, 16, canvas.width - 32, 42);
    ctx.fillStyle = '#529970';
    ctx.fillRect(32, 30, 14, 14);
    ctx.fillStyle = '#F4F4F5';
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText('LAB SOFTWARE — CURRICULUM & REPOS', 58, 43);

    // Clean syntax-like code bars
    const lines = [
      { w: 220, color: '#529970', x: 42 },
      { w: 360, color: '#A1A1AA', x: 64 },
      { w: 290, color: '#71717A', x: 64 },
      { w: 410, color: '#3F7D58', x: 86 },
      { w: 240, color: '#A1A1AA', x: 64 },
      { w: 180, color: '#529970', x: 42 },
    ];
    lines.forEach((line, idx) => {
      ctx.fillStyle = line.color;
      ctx.fillRect(line.x, 86 + idx * 28, line.w, 10);
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function DualMonitorDesk({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Desk top & frame */}
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.3, 0.08, 1.05]} />
        <meshStandardMaterial color="#34343B" roughness={0.65} />
      </mesh>
      <mesh position={[-1.02, 0.36, 0]} castShadow>
        <boxGeometry args={[0.08, 0.72, 0.85]} />
        <meshStandardMaterial color="#202024" roughness={0.6} />
      </mesh>
      <mesh position={[1.02, 0.36, 0]} castShadow>
        <boxGeometry args={[0.08, 0.72, 0.85]} />
        <meshStandardMaterial color="#202024" roughness={0.6} />
      </mesh>

      {/* Dual Monitors */}
      {[-0.48, 0.48].map((mx, idx) => (
        <group
          key={idx}
          position={[mx, 1.06, -0.25]}
          rotation={[0, idx === 0 ? 0.14 : -0.14, 0]}
        >
          <mesh castShadow>
            <boxGeometry args={[0.84, 0.48, 0.04]} />
            <meshStandardMaterial color="#18181B" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0, 0.028]}>
            <planeGeometry args={[0.78, 0.42]} />
            <meshBasicMaterial color={idx === 0 ? '#24352C' : '#20262E'} />
          </mesh>
          <mesh position={[0, -0.26, -0.02]} castShadow>
            <boxGeometry args={[0.08, 0.12, 0.08]} />
            <meshStandardMaterial color="#27272C" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Desk chair */}
      <group position={[0, 0, 0.82]}>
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
  );
}

export function SoftwareLabProps() {
  const codeTexture = useMemo(() => createCodeWallTexture(), []);

  useEffect(() => {
    return () => {
      codeTexture.dispose();
    };
  }, [codeTexture]);

  return (
    <group>
      {/* Interactive floor ring */}
      <mesh position={[12, 0.022, -7.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.55, 2.66, 48]} />
        <meshBasicMaterial
          color="#529970"
          transparent
          opacity={0.35}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      {/* Dual-monitor developer desks */}
      <DualMonitorDesk position={[9.8, 0, -7.8]} />
      <DualMonitorDesk position={[14.2, 0, -7.8]} />

      {/* Code wall screen on North wall */}
      <group position={[12, 1.48, -12.82]}>
        <mesh castShadow>
          <boxGeometry args={[4.8, 1.66, 0.08]} />
          <meshStandardMaterial color="#242429" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.052]}>
          <planeGeometry args={[4.58, 1.48]} />
          <meshBasicMaterial map={codeTexture} />
        </mesh>
      </group>

      {/* Server tower in NE corner */}
      <group position={[16.9, 0, -11.5]}>
        <mesh position={[0, 1.02, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.96, 2.04, 1.04]} />
          <meshStandardMaterial color="#1E1E24" roughness={0.55} metalness={0.2} />
        </mesh>
        {[0.45, 0.85, 1.25, 1.65].map((y) => (
          <mesh key={y} position={[0, y, 0.535]}>
            <boxGeometry args={[0.64, 0.035, 0.02]} />
            <meshBasicMaterial color="#529970" />
          </mesh>
        ))}
      </group>
    </group>
  );
}
