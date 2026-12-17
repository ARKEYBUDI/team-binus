import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

function createRoboticsBoardTexture(): THREE.CanvasTexture {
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

    // Subtle schematic grid
    ctx.strokeStyle = '#232329';
    ctx.lineWidth = 1;
    for (let x = 40; x < canvas.width - 20; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 20);
      ctx.lineTo(x, canvas.height - 20);
      ctx.stroke();
    }

    ctx.fillStyle = '#3F7D58';
    ctx.fillRect(42, 42, 56, 8);

    ctx.fillStyle = '#F4F4F5';
    ctx.font = '600 28px Inter, system-ui, sans-serif';
    ctx.fillText('LAB ROBOTIK — KINEMATICS & EMBEDDED', 42, 88);

    // Procedural arm schematic wireframe
    ctx.strokeStyle = '#529970';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(90, 226);
    ctx.lineTo(136, 154);
    ctx.lineTo(222, 132);
    ctx.lineTo(256, 172);
    ctx.stroke();

    ctx.fillStyle = '#D4D4D8';
    ctx.font = '500 16px Inter, system-ui, sans-serif';
    ctx.fillText('6-DOF ARM  |  ROS2 CONTROL  |  PID TELEMETRY', 310, 184);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function Workbench({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.5, 0.08, 1.3]} />
        <meshStandardMaterial color="#8B6E52" roughness={0.65} />
      </mesh>
      <mesh position={[-1.08, 0.38, -0.5]} castShadow>
        <boxGeometry args={[0.1, 0.76, 0.1]} />
        <meshStandardMaterial color="#27272C" roughness={0.55} />
      </mesh>
      <mesh position={[1.08, 0.38, -0.5]} castShadow>
        <boxGeometry args={[0.1, 0.76, 0.1]} />
        <meshStandardMaterial color="#27272C" roughness={0.55} />
      </mesh>
      <mesh position={[-1.08, 0.38, 0.5]} castShadow>
        <boxGeometry args={[0.1, 0.76, 0.1]} />
        <meshStandardMaterial color="#27272C" roughness={0.55} />
      </mesh>
      <mesh position={[1.08, 0.38, 0.5]} castShadow>
        <boxGeometry args={[0.1, 0.76, 0.1]} />
        <meshStandardMaterial color="#27272C" roughness={0.55} />
      </mesh>
    </group>
  );
}

function RoboticArmModel({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Base turret */}
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.26, 0.3, 0.12, 16]} />
        <meshStandardMaterial color="#26262C" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.18, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.18, 0.14, 16]} />
        <meshStandardMaterial color="#3F7D58" roughness={0.55} />
      </mesh>
      {/* Lower arm */}
      <group position={[0, 0.25, 0]} rotation={[0.2, 0.3, -0.35]}>
        <mesh position={[0, 0.24, 0]} castShadow>
          <boxGeometry args={[0.1, 0.48, 0.1]} />
          <meshStandardMaterial color="#D4D4D8" roughness={0.45} metalness={0.25} />
        </mesh>
        {/* Elbow joint */}
        <mesh position={[0, 0.48, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.08, 0.08, 0.14, 12]} />
          <meshStandardMaterial color="#529970" roughness={0.5} />
        </mesh>
        {/* Upper arm + gripper */}
        <group position={[0, 0.48, 0]} rotation={[0.45, 0, 0.75]}>
          <mesh position={[0, 0.2, 0]} castShadow>
            <boxGeometry args={[0.08, 0.4, 0.08]} />
            <meshStandardMaterial color="#2E2E34" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.42, 0]} castShadow>
            <boxGeometry args={[0.16, 0.05, 0.08]} />
            <meshStandardMaterial color="#A1A1AA" metalness={0.4} roughness={0.4} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

function RoverChassisModel({ position }: { position: [number, number, number] }) {
  const wheelPositions: Array<[number, number, number]> = [
    [-0.28, 0.09, -0.26],
    [0.28, 0.09, -0.26],
    [-0.28, 0.09, 0.26],
    [0.28, 0.09, 0.26],
  ];

  return (
    <group position={position}>
      <mesh position={[0, 0.14, 0]} castShadow>
        <boxGeometry args={[0.48, 0.1, 0.68]} />
        <meshStandardMaterial color="#34343B" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.22, -0.1]} castShadow>
        <boxGeometry args={[0.32, 0.08, 0.3]} />
        <meshStandardMaterial color="#3F7D58" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.34, 0.16]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.28, 8]} />
        <meshStandardMaterial color="#A1A1AA" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.48, 0.16]} castShadow>
        <boxGeometry args={[0.18, 0.07, 0.09]} />
        <meshStandardMaterial color="#18181B" roughness={0.4} />
      </mesh>
      {wheelPositions.map((wPos, idx) => (
        <mesh key={idx} position={wPos} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.09, 0.09, 0.07, 14]} />
          <meshStandardMaterial color="#1E1E24" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

export function RoboticsLabProps() {
  const boardTexture = useMemo(() => createRoboticsBoardTexture(), []);

  useEffect(() => {
    return () => {
      boardTexture.dispose();
    };
  }, [boardTexture]);

  return (
    <group>
      {/* Interactive floor zone ring */}
      <mesh position={[-12, 0.022, -7.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.55, 2.66, 48]} />
        <meshBasicMaterial
          color="#3F7D58"
          transparent
          opacity={0.35}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      {/* Two technical workbenches */}
      <Workbench position={[-14.2, 0, -7.8]} />
      <Workbench position={[-9.8, 0, -7.8]} />

      {/* Procedural robotic arm on left workbench */}
      <RoboticArmModel position={[-14.2, 0.82, -7.8]} />

      {/* Procedural rover chassis on right workbench */}
      <RoverChassisModel position={[-9.8, 0.82, -7.8]} />

      {/* Technical schematic display board on North wall */}
      <group position={[-12, 1.48, -12.82]}>
        <mesh castShadow>
          <boxGeometry args={[4.8, 1.66, 0.08]} />
          <meshStandardMaterial color="#242429" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.052]}>
          <planeGeometry args={[4.58, 1.48]} />
          <meshBasicMaterial map={boardTexture} />
        </mesh>
      </group>

      {/* West tool cabinet */}
      <group position={[-17.2, 0, -11.05]}>
        <mesh position={[0, 0.82, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.78, 1.64, 2.2]} />
          <meshStandardMaterial color="#2B2B32" roughness={0.7} />
        </mesh>
        <mesh position={[0.405, 1.15, 0]}>
          <boxGeometry args={[0.02, 0.04, 1.8]} />
          <meshStandardMaterial color="#529970" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}
