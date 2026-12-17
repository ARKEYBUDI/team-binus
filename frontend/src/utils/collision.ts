import {
  GALLERY_FRAME_SLOTS,
  INTERACTION_SPOTS,
  MEETING_CHAIRS,
  PRIVATE_OFFICE_DOORS,
  ROOMS,
} from '../config/officeLayout.ts';
import type {
  AABB2D,
  ColliderBox,
  ProximityPrompt,
  RoomId,
  RoomSlot,
  UserProfile,
} from '../types/office.ts';

export function circleIntersectsAABB(
  x: number,
  z: number,
  radius: number,
  box: AABB2D,
): boolean {
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

export function isInsideWalkableOffice(x: number, z: number, radius: number): boolean {
  return (
    x >= -18 + radius &&
    x <= 18 - radius &&
    z >= -13 + radius &&
    z <= 22.5 - radius
  );
}

function collidesAt(
  x: number,
  z: number,
  radius: number,
  colliders: ColliderBox[],
): boolean {
  if (!isInsideWalkableOffice(x, z, radius)) {
    return true;
  }
  for (let i = 0; i < colliders.length; i += 1) {
    if (circleIntersectsAABB(x, z, radius, colliders[i].bounds)) {
      return true;
    }
  }
  return false;
}

export function resolveAvatarMovement(
  currentX: number,
  currentZ: number,
  nextX: number,
  nextZ: number,
  radius: number,
  colliders: ColliderBox[],
): { x: number; z: number } {
  let resolvedX = currentX;
  let resolvedZ = currentZ;

  if (!collidesAt(nextX, resolvedZ, radius, colliders)) {
    resolvedX = nextX;
  }

  if (!collidesAt(resolvedX, nextZ, radius, colliders)) {
    resolvedZ = nextZ;
  }

  return { x: resolvedX, z: resolvedZ };
}

export function detectRoomAtPosition(x: number, z: number): RoomId {
  for (let i = 0; i < ROOMS.length; i += 1) {
    const room = ROOMS[i];
    if (room.id === 'lobby') {
      continue;
    }
    const { minX, maxX, minZ, maxZ } = room.bounds;
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
      return room.id;
    }
  }
  return 'lobby';
}

export function findNearestProximityPrompt(
  x: number,
  z: number,
  currentRoomId: RoomId,
  galleryProfiles: UserProfile[],
  profile?: UserProfile | null,
  unlockedRooms?: Record<RoomSlot, boolean>,
  seatedChairId?: string | null,
  occupiedSeatIds?: Set<string>,
): ProximityPrompt | null {
  const isAdmin = profile?.role === 'admin';

  if (currentRoomId === 'meeting') {
    if (seatedChairId) {
      return {
        id: 'meeting-chair-stand',
        kind: 'meeting_chair_stand',
        label: 'Kursi Meeting',
        promptText: 'Tekan E atau WASD untuk berdiri',
        seatId: seatedChairId,
      };
    }

    let closestChairId = '';
    let closestChairLabel = '';
    let closestDist = 1.45;
    for (let i = 0; i < MEETING_CHAIRS.length; i += 1) {
      const chair = MEETING_CHAIRS[i];
      if (occupiedSeatIds?.has(chair.id)) {
        continue;
      }
      const dist = Math.hypot(
        x - chair.chairPosition[0],
        z - chair.chairPosition[2],
      );
      if (dist <= closestDist) {
        closestDist = dist;
        closestChairId = chair.id;
        closestChairLabel = chair.label;
      }
    }
    if (closestChairId) {
      return {
        id: `seat-${closestChairId}`,
        kind: 'meeting_chair_sit',
        label: closestChairLabel,
        promptText: `Tekan E untuk duduk di ${closestChairLabel}`,
        seatId: closestChairId,
      };
    }
  }

  if (currentRoomId === 'lobby' && z >= 12.0 && !isAdmin) {
    for (let i = 0; i < PRIVATE_OFFICE_DOORS.length; i += 1) {
      const door = PRIVATE_OFFICE_DOORS[i];
      if (unlockedRooms?.[door.slot]) {
        continue;
      }
      const dist = Math.hypot(x - door.interactPosition[0], z - door.interactPosition[2]);
      if (dist <= door.radius) {
        const canUnlock =
          door.slot !== 'admin_room' &&
          Boolean(profile?.room_access_enabled) &&
          profile?.room_slot === door.slot;
        if (canUnlock) {
          return {
            id: `door-locked-${door.slot}`,
            kind: 'room_door_locked',
            label: door.label,
            promptText: `Tekan E untuk memasukkan Kunci Akses ${door.label}`,
            roomSlot: door.slot,
          };
        }
        return {
          id: `door-denied-${door.slot}`,
          kind: 'room_door_denied',
          label: door.label,
          promptText:
            door.slot === 'admin_room'
              ? 'Akses Ditolak: Ruang Admin khusus Administrator'
              : 'Akses Terkunci: Ruangan ini bukan slot Anda atau izin belum aktif',
          roomSlot: door.slot,
        };
      }
    }
  }
  if (currentRoomId === 'dokumen') {
    const spot = INTERACTION_SPOTS.dokumenTerminal;
    const dist = Math.hypot(x - spot.position[0], z - spot.position[2]);
    if (dist <= spot.radius) {
      return {
        id: 'dokumen-terminal',
        kind: 'dokumen',
        label: 'Archive Terminal',
        promptText: 'Tekan E untuk membuka Ruang Dokumen',
      };
    }
  }

  if (currentRoomId === 'robotik') {
    const spot = INTERACTION_SPOTS.robotikWorkbench;
    const dist = Math.hypot(x - spot.position[0], z - spot.position[2]);
    if (dist <= spot.radius) {
      return {
        id: 'robotik-workbench',
        kind: 'robotik',
        label: 'Robotics Workbench',
        promptText: 'Tekan E untuk membuka Modul Lab Robotik',
      };
    }
  }

  if (currentRoomId === 'software') {
    const spot = INTERACTION_SPOTS.softwareDesk;
    const dist = Math.hypot(x - spot.position[0], z - spot.position[2]);
    if (dist <= spot.radius) {
      return {
        id: 'software-desk',
        kind: 'software',
        label: 'Developer Workstation',
        promptText: 'Tekan E untuk membuka Modul Lab Software',
      };
    }
  }

  if (currentRoomId === 'admin_room' && (isAdmin || !profile)) {
    const spot = INTERACTION_SPOTS.adminDesk;
    const dist = Math.hypot(x - spot.position[0], z - spot.position[2]);
    if (dist <= spot.radius) {
      return {
        id: 'admin-desk',
        kind: 'admin_desk',
        label: 'Admin Desk',
        promptText: 'Tekan E untuk membuka Meja Kerja & Penugasan Admin',
      };
    }
  }

  if (
    currentRoomId === 'member_room_1' &&
    (!profile ||
      isAdmin ||
      (profile.room_access_enabled &&
        profile.room_slot === 'member_room_1' &&
        Boolean(unlockedRooms?.member_room_1)))
  ) {
    const spot = INTERACTION_SPOTS.memberDesk1;
    const dist = Math.hypot(x - spot.position[0], z - spot.position[2]);
    if (dist <= spot.radius) {
      return {
        id: 'member-desk-1',
        kind: 'member_desk_1',
        label: 'Meja Ruang Member 1',
        promptText: 'Tekan E untuk melihat & update tugas di Ruang Member 1',
      };
    }
  }

  if (
    currentRoomId === 'member_room_2' &&
    (!profile ||
      isAdmin ||
      (profile.room_access_enabled &&
        profile.room_slot === 'member_room_2' &&
        Boolean(unlockedRooms?.member_room_2)))
  ) {
    const spot = INTERACTION_SPOTS.memberDesk2;
    const dist = Math.hypot(x - spot.position[0], z - spot.position[2]);
    if (dist <= spot.radius) {
      return {
        id: 'member-desk-2',
        kind: 'member_desk_2',
        label: 'Meja Ruang Member 2',
        promptText: 'Tekan E untuk melihat & update tugas di Ruang Member 2',
      };
    }
  }

  if (currentRoomId === 'galeri') {
    let closestSlotIndex = -1;
    let closestDist = 1.65;
    const count = Math.min(galleryProfiles.length, GALLERY_FRAME_SLOTS.length);
    for (let i = 0; i < count; i += 1) {
      const slot = GALLERY_FRAME_SLOTS[i];
      const dist = Math.hypot(
        x - slot.interactPosition[0],
        z - slot.interactPosition[2],
      );
      if (dist <= closestDist) {
        closestDist = dist;
        closestSlotIndex = i;
      }
    }
    if (closestSlotIndex >= 0) {
      const profile = galleryProfiles[closestSlotIndex];
      return {
        id: `gallery-frame-${profile.id}`,
        kind: 'gallery_frame',
        label: profile.full_name,
        promptText: `Tekan E untuk melihat profil ${profile.full_name}`,
        profile,
      };
    }
  }

  return null;
}
