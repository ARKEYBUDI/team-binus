import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  PRIVATE_OFFICE_DOORS,
  type PrivateOfficeDoorSpec,
} from '../../../config/officeLayout.ts';
import { useOfficeStore } from '../../../store/useOfficeStore.ts';
import type { DeskTask, MemberRoomSlot, UserProfile } from '../../../types/office.ts';

function createOfficeNameplateTexture(
  roomTitle: string,
  occupantName: string,
  division: string,
  accentColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#2E2E34';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

    ctx.fillStyle = accentColor;
    ctx.fillRect(16, 22, 10, 116);

    ctx.fillStyle = '#529970';
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText(roomTitle.toUpperCase(), 42, 44);

    ctx.fillStyle = '#F4F4F5';
    ctx.font = '600 30px Inter, system-ui, sans-serif';
    ctx.fillText(occupantName.slice(0, 22), 42, 90);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '500 20px Inter, system-ui, sans-serif';
    ctx.fillText(division.slice(0, 28), 42, 128);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createAdminScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#202024';
    ctx.fillRect(16, 16, 480, 44);
    ctx.fillStyle = '#3F7D58';
    ctx.fillRect(28, 30, 16, 16);
    ctx.fillStyle = '#F4F4F5';
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText('TASK ASSIGNMENT CONSOLE', 56, 44);

    for (let i = 0; i < 3; i += 1) {
      const y = 78 + i * 60;
      ctx.fillStyle = '#202024';
      ctx.fillRect(16, y, 480, 44);
      ctx.fillStyle = '#529970';
      ctx.fillRect(16, y, 6, 44);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function WallNameplate({
  position,
  roomTitle,
  occupant,
  fallbackLabel,
  accentColor,
}: {
  position: [number, number, number];
  roomTitle: string;
  occupant: UserProfile | undefined;
  fallbackLabel: string;
  accentColor: string;
}) {
  const occupantName = occupant ? occupant.full_name : fallbackLabel;
  const division = occupant ? occupant.division : 'Belum Ditugaskan';

  const texture = useMemo(
    () => createOfficeNameplateTexture(roomTitle, occupantName, division, accentColor),
    [roomTitle, occupantName, division, accentColor],
  );

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <group position={position}>
      <mesh castShadow>
        <boxGeometry args={[1.95, 0.62, 0.05]} />
        <meshStandardMaterial color="#242429" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0, 0.032]}>
        <planeGeometry args={[1.86, 0.54]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}

function OfficeChair({
  position,
  rotationY = 0,
  accentColor = '#3F7D58',
}: {
  position: [number, number, number];
  rotationY?: number;
  accentColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 0.4, 8]} />
        <meshStandardMaterial color="#27272A" metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[0.26, 0.26, 0.04, 5]} />
        <meshStandardMaterial color="#27272A" metalness={0.3} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.52, 0.08, 0.5]} />
        <meshStandardMaterial color="#2E2E34" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.76, -0.22]} castShadow>
        <boxGeometry args={[0.48, 0.52, 0.07]} />
        <meshStandardMaterial color={accentColor} roughness={0.75} />
      </mesh>
    </group>
  );
}

function MemberOfficeDesk({
  centerX,
  roomSlot,
  tasks,
  occupant,
  ringColor,
}: {
  centerX: number;
  roomSlot: MemberRoomSlot;
  tasks: DeskTask[];
  occupant: UserProfile | undefined;
  ringColor: string;
}) {
  const activeTasks = tasks.filter((t) => t.room_slot === roomSlot && t.status !== 'done');
  const folderCount = Math.min(4, activeTasks.length);
  const hasHighPriority = activeTasks.some((t) => t.priority === 'high');
  const statusBeaconColor =
    activeTasks.length === 0 ? '#529970' : hasHighPriority ? '#B08A3E' : '#3F7D58';

  return (
    <group>
      {/* Interactive floor zone ring */}
      <mesh position={[centerX, 0.022, 18.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.65, 1.75, 44]} />
        <meshBasicMaterial
          color={ringColor}
          transparent
          opacity={0.42}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      {/* Workstation Desk */}
      <group position={[centerX, 0, 18.9]}>
        <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.1, 0.08, 0.96]} />
          <meshStandardMaterial color="#9C7E5E" roughness={0.62} />
        </mesh>
        <mesh position={[-0.92, 0.36, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.08, 0.72, 0.8]} />
          <meshStandardMaterial color="#232328" roughness={0.6} />
        </mesh>
        <mesh position={[0.92, 0.36, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.08, 0.72, 0.8]} />
          <meshStandardMaterial color="#232328" roughness={0.6} />
        </mesh>

        {/* Widescreen monitor */}
        <mesh position={[0, 0.88, -0.22]} castShadow>
          <boxGeometry args={[0.12, 0.2, 0.1]} />
          <meshStandardMaterial color="#27272A" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.13, -0.2]} castShadow>
          <boxGeometry args={[1.08, 0.56, 0.04]} />
          <meshStandardMaterial color="#18181B" roughness={0.45} />
        </mesh>
        <mesh position={[0, 1.13, -0.174]}>
          <planeGeometry args={[1.0, 0.48]} />
          <meshBasicMaterial color="#1F2B25" />
        </mesh>

        {/* Keyboard */}
        <mesh position={[0, 0.795, 0.14]} castShadow>
          <boxGeometry args={[0.46, 0.02, 0.16]} />
          <meshStandardMaterial color="#27272A" roughness={0.6} />
        </mesh>

        {/* Task Status Beacon Bar on desk corner */}
        <mesh position={[0.78, 0.8, -0.28]} castShadow>
          <boxGeometry args={[0.24, 0.04, 0.12]} />
          <meshBasicMaterial color={statusBeaconColor} />
        </mesh>

        {/* Physical Task Folder Stack on desk right */}
        {Array.from({ length: folderCount }).map((_, idx) => (
          <mesh
            key={idx}
            position={[0.72, 0.805 + idx * 0.036, 0.12]}
            rotation={[0, idx * 0.08 - 0.05, 0]}
            castShadow
          >
            <boxGeometry args={[0.32, 0.028, 0.24]} />
            <meshStandardMaterial
              color={idx === folderCount - 1 && hasHighPriority ? '#B08A3E' : '#3F7D58'}
              roughness={0.7}
            />
          </mesh>
        ))}
      </group>

      {/* Ergonomic chair */}
      <OfficeChair
        position={[centerX, 0, 19.72]}
        rotationY={Math.PI}
        accentColor={occupant?.avatar_color ?? ringColor}
      />
    </group>
  );
}

function SecurityDoor({
  door,
  isOpen,
  canUnlock,
}: {
  door: PrivateOfficeDoorSpec;
  isOpen: boolean;
  canUnlock: boolean;
}) {
  const leafGroupRef = useRef<THREE.Group>(null);
  const progressRef = useRef(isOpen ? 1 : 0);

  useLayoutEffect(() => {
    const p = progressRef.current;
    const zPhase = Math.min(1, p * 4);
    const xPhase = Math.max(0, (p - 0.15) / 0.85);
    if (leafGroupRef.current) {
      leafGroupRef.current.position.set(
        door.centerX + door.openSlideX * xPhase,
        0,
        14.5 + zPhase * 0.24,
      );
    }
  }, [door.centerX, door.openSlideX]);

  useFrame((_, rawDelta) => {
    const target = isOpen ? 1 : 0;
    const step = Math.min(1, rawDelta * 6.5);
    progressRef.current = THREE.MathUtils.lerp(progressRef.current, target, step);

    if (leafGroupRef.current) {
      const p = progressRef.current;
      const zPhase = Math.min(1, p * 4);
      const xPhase = Math.max(0, (p - 0.15) / 0.85);
      leafGroupRef.current.position.x = door.centerX + door.openSlideX * xPhase;
      leafGroupRef.current.position.z = 14.5 + zPhase * 0.24;
    }
  });

  const ledColor = isOpen ? '#529970' : canUnlock ? '#B08A3E' : '#9E4A4A';
  const leafWidth = door.width - 0.18;

  return (
    <group>
      {/* Slim anodized aluminum door jambs & overhead track inside doorway */}
      <mesh position={[door.centerX - door.width / 2 + 0.045, 1.18, 14.5]} castShadow>
        <boxGeometry args={[0.07, 2.36, 0.14]} />
        <meshStandardMaterial color="#27272C" metalness={0.35} roughness={0.45} />
      </mesh>
      <mesh position={[door.centerX + door.width / 2 - 0.045, 1.18, 14.5]} castShadow>
        <boxGeometry args={[0.07, 2.36, 0.14]} />
        <meshStandardMaterial color="#27272C" metalness={0.35} roughness={0.45} />
      </mesh>
      <mesh position={[door.centerX, 2.41, 14.5]} castShadow>
        <boxGeometry args={[door.width - 0.04, 0.08, 0.16]} />
        <meshStandardMaterial color="#202024" metalness={0.3} roughness={0.5} />
      </mesh>

      {/* Corridor-side access reader & status LED */}
      <group position={[door.centerX + door.width / 2 - 0.16, 1.24, 14.31]}>
        <mesh castShadow>
          <boxGeometry args={[0.14, 0.24, 0.05]} />
          <meshStandardMaterial color="#18181B" roughness={0.4} metalness={0.25} />
        </mesh>
        <mesh position={[0, 0.06, -0.028]}>
          <planeGeometry args={[0.08, 0.032]} />
          <meshBasicMaterial color={ledColor} />
        </mesh>
        <mesh position={[0, -0.04, -0.028]}>
          <planeGeometry args={[0.08, 0.09]} />
          <meshBasicMaterial color="#27272F" />
        </mesh>
      </group>

      {/* Animated sliding glass door leaf */}
      <group ref={leafGroupRef}>
        <mesh position={[0, 1.18, 0]}>
          <boxGeometry args={[leafWidth, 2.2, 0.045]} />
          <meshStandardMaterial
            color={isOpen ? '#9EC4B0' : '#8CA49A'}
            transparent
            opacity={0.36}
            roughness={0.18}
            metalness={0.1}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[0, 2.32, 0]} castShadow>
          <boxGeometry args={[leafWidth, 0.06, 0.06]} />
          <meshStandardMaterial color="#27272C" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.04, 0]} castShadow>
          <boxGeometry args={[leafWidth, 0.06, 0.06]} />
          <meshStandardMaterial color="#27272C" roughness={0.45} />
        </mesh>
        <mesh position={[leafWidth / 2 - 0.18, 1.08, -0.05]} castShadow>
          <boxGeometry args={[0.035, 0.55, 0.04]} />
          <meshStandardMaterial color="#A1A1AA" metalness={0.45} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
}

export function WorkspaceWingProps() {
  const galleryProfiles = useOfficeStore((state) => state.galleryProfiles);
  const deskTasks = useOfficeStore((state) => state.deskTasks);
  const profile = useOfficeStore((state) => state.profile);
  const unlockedRooms = useOfficeStore((state) => state.unlockedRooms);
  const adminScreenTexture = useMemo(() => createAdminScreenTexture(), []);

  useEffect(() => {
    return () => {
      adminScreenTexture.dispose();
    };
  }, [adminScreenTexture]);

  const adminOccupant = galleryProfiles.find((p) => p.room_slot === 'admin_room');
  const member1Occupant = galleryProfiles.find((p) => p.room_slot === 'member_room_1');
  const member2Occupant = galleryProfiles.find((p) => p.room_slot === 'member_room_2');

  return (
    <group>
      {/* Private Office Sliding Security Doors */}
      {PRIVATE_OFFICE_DOORS.map((door) => {
        const isAdmin = profile?.role === 'admin';
        const isOpen = isAdmin || unlockedRooms[door.slot];
        const canUnlock =
          !isOpen &&
          door.slot !== 'admin_room' &&
          Boolean(profile?.room_access_enabled) &&
          profile?.room_slot === door.slot;
        return (
          <SecurityDoor
            key={door.slot}
            door={door}
            isOpen={isOpen}
            canUnlock={canUnlock}
          />
        );
      })}

      {/* Dynamic Wall Nameplates mounted along Workspace Hallway glass-wainscot panels */}
      <WallNameplate
        position={[-15.73, 1.15, 14.68]}
        roomTitle="Ruang Member 1"
        occupant={member1Occupant}
        fallbackLabel="Slot Member 1"
        accentColor="#529970"
      />
      <WallNameplate
        position={[-3.2, 1.15, 14.68]}
        roomTitle="Ruang Admin"
        occupant={adminOccupant}
        fallbackLabel="Workspace Admin"
        accentColor="#3F7D58"
      />
      <WallNameplate
        position={[15.73, 1.15, 14.68]}
        roomTitle="Ruang Member 2"
        occupant={member2Occupant}
        fallbackLabel="Slot Member 2"
        accentColor="#529970"
      />

      {/* ==================== RUANG ADMIN ==================== */}
      <group>
        <mesh position={[0, 0.022, 18.8]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.85, 1.95, 48]} />
          <meshBasicMaterial
            color="#3F7D58"
            transparent
            opacity={0.45}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
            polygonOffsetUnits={-2}
          />
        </mesh>

        {/* Executive Desk */}
        <group position={[0, 0, 18.9]}>
          <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.7, 0.09, 1.1]} />
            <meshStandardMaterial color="#7B5E43" roughness={0.58} />
          </mesh>
          <mesh position={[-1.18, 0.36, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.12, 0.72, 0.92]} />
            <meshStandardMaterial color="#232328" roughness={0.6} />
          </mesh>
          <mesh position={[1.18, 0.36, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.12, 0.72, 0.92]} />
            <meshStandardMaterial color="#232328" roughness={0.6} />
          </mesh>

          {/* Dual Monitors */}
          {[-0.5, 0.5].map((mx, idx) => (
            <group
              key={idx}
              position={[mx, 1.11, -0.26]}
              rotation={[0, idx === 0 ? 0.14 : -0.14, 0]}
            >
              <mesh castShadow>
                <boxGeometry args={[0.9, 0.52, 0.04]} />
                <meshStandardMaterial color="#18181B" roughness={0.45} />
              </mesh>
              <mesh position={[0, 0, 0.028]}>
                <planeGeometry args={[0.84, 0.46]} />
                <meshBasicMaterial map={adminScreenTexture} />
              </mesh>
            </group>
          ))}

          {/* Desk Lamp */}
          <mesh position={[-1.08, 0.81, -0.32]} castShadow>
            <cylinderGeometry args={[0.09, 0.11, 0.04, 12]} />
            <meshStandardMaterial color="#27272C" roughness={0.5} />
          </mesh>
          <mesh position={[-1.08, 1.0, -0.32]} castShadow>
            <cylinderGeometry args={[0.02, 0.02, 0.38, 8]} />
            <meshStandardMaterial color="#A1A1AA" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[-0.98, 1.16, -0.26]} castShadow>
            <boxGeometry args={[0.24, 0.05, 0.1]} />
            <meshStandardMaterial color="#27272C" roughness={0.5} />
          </mesh>
        </group>

        {/* Admin Ergonomic Chair & Visitor Chair */}
        <OfficeChair position={[0, 0, 19.8]} rotationY={Math.PI} accentColor="#3F7D58" />
        <OfficeChair position={[0, 0, 17.25]} rotationY={0} accentColor="#2E2E34" />

        {/* Admin Side Credenza */}
        <group position={[-5.15, 0, 19.0]}>
          <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.72, 0.84, 1.85]} />
            <meshStandardMaterial color="#2B2B32" roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.86, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.78, 0.04, 1.9]} />
            <meshStandardMaterial color="#7B5E43" roughness={0.62} />
          </mesh>
        </group>
      </group>

      {/* ==================== RUANG MEMBER 1 ==================== */}
      <MemberOfficeDesk
        centerX={-12}
        roomSlot="member_room_1"
        tasks={deskTasks}
        occupant={member1Occupant}
        ringColor="#529970"
      />
      <group position={[-17.15, 0, 17.2]}>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.68, 1.44, 1.65]} />
          <meshStandardMaterial color="#2B2B32" roughness={0.75} />
        </mesh>
      </group>

      {/* ==================== RUANG MEMBER 2 ==================== */}
      <MemberOfficeDesk
        centerX={12}
        roomSlot="member_room_2"
        tasks={deskTasks}
        occupant={member2Occupant}
        ringColor="#529970"
      />
      <group position={[17.15, 0, 17.2]}>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.68, 1.44, 1.65]} />
          <meshStandardMaterial color="#2B2B32" roughness={0.75} />
        </mesh>
      </group>
    </group>
  );
}
