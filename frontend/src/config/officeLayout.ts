import type {
  AvatarColorOption,
  ColliderBox,
  GalleryFrameSlot,
  RoomDefinition,
  RoomSlot,
  WallSegment,
} from '../types/office.ts';

export const AVATAR_RADIUS = 0.42;
export const AVATAR_SPEED = 5.6;
export const SPAWN_POSITION: [number, number, number] = [0, 0, 5.8];

export const WALL_THICKNESS = 0.28;
export const WALL_HEIGHT = 2.4;
export const CUTAWAY_WALL_HEIGHT = 0.55;

export const AVATAR_COLOR_OPTIONS: AvatarColorOption[] = [
  { id: 'sage', label: 'Forest Sage', hex: '#3F7D58' },
  { id: 'slate', label: 'Slate Blue', hex: '#476C8A' },
  { id: 'terracotta', label: 'Muted Clay', hex: '#A65E46' },
  { id: 'ochre', label: 'Warm Ochre', hex: '#B08A3E' },
  { id: 'plum', label: 'Dusty Plum', hex: '#765778' },
  { id: 'teal', label: 'Deep Teal', hex: '#3D7A7A' },
];

export const ROOMS: RoomDefinition[] = [
  {
    id: 'meeting',
    name: 'Ruang Meeting',
    subtitle: 'Team Chat, Notes & Audio Status',
    bounds: { minX: -6, maxX: 6, minZ: -13, maxZ: -3 },
    floorColor: '#C7D1C9',
    accentColor: '#3F7D58',
    labelPosition: [0, 0.02, -4.1],
  },
  {
    id: 'robotik',
    name: 'Lab Robotik',
    subtitle: 'Robotics Learning Module',
    bounds: { minX: -18, maxX: -6, minZ: -13, maxZ: -3 },
    floorColor: '#C8CDD2',
    accentColor: '#3F7D58',
    labelPosition: [-12, 0.02, -4.1],
  },
  {
    id: 'software',
    name: 'Lab Software',
    subtitle: 'Software Learning Module',
    bounds: { minX: 6, maxX: 18, minZ: -13, maxZ: -3 },
    floorColor: '#C6CCD4',
    accentColor: '#529970',
    labelPosition: [12, 0.02, -4.1],
  },
  {
    id: 'galeri',
    name: 'Ruang Galeri Tim',
    subtitle: 'Team Portrait Gallery',
    bounds: { minX: -18, maxX: -6, minZ: 1.5, maxZ: 11.5 },
    floorColor: '#D5CFC5',
    accentColor: '#3F7D58',
    labelPosition: [-12, 0.02, 10.1],
  },
  {
    id: 'dokumen',
    name: 'Ruang Dokumen',
    subtitle: 'Cloud Links & Storage Hub',
    bounds: { minX: 6, maxX: 18, minZ: 1.5, maxZ: 11.5 },
    floorColor: '#D2CBC0',
    accentColor: '#529970',
    labelPosition: [12, 0.02, 10.1],
  },
  {
    id: 'admin_room',
    name: 'Ruang Admin',
    subtitle: 'Admin Office & Task Assignment',
    bounds: { minX: -6, maxX: 6, minZ: 14.5, maxZ: 22.5 },
    floorColor: '#CBC8C0',
    accentColor: '#3F7D58',
    labelPosition: [0, 0.02, 21.1],
  },
  {
    id: 'member_room_1',
    name: 'Ruang Member 1',
    subtitle: 'Private Workstation & Tasks',
    bounds: { minX: -18, maxX: -6, minZ: 14.5, maxZ: 22.5 },
    floorColor: '#C9D0CC',
    accentColor: '#529970',
    labelPosition: [-12, 0.02, 21.1],
  },
  {
    id: 'member_room_2',
    name: 'Ruang Member 2',
    subtitle: 'Private Workstation & Tasks',
    bounds: { minX: 6, maxX: 18, minZ: 14.5, maxZ: 22.5 },
    floorColor: '#C9CDD3',
    accentColor: '#529970',
    labelPosition: [12, 0.02, 21.1],
  },
  {
    id: 'lobby',
    name: 'Central Lobby',
    subtitle: 'Main Concourse & Workspace Hall',
    bounds: { minX: -18, maxX: 18, minZ: -3, maxZ: 14.5 },
    floorColor: '#D8D5CE',
    accentColor: '#529970',
    labelPosition: [0, 0.02, 2.2],
  },
];

export const WALL_SEGMENTS: WallSegment[] = [
  // Outer Perimeter (trimmed at corners so zero wall meshes overlap)
  { id: 'outer-north', position: [0, WALL_HEIGHT / 2, -13], size: [36.28, WALL_HEIGHT, WALL_THICKNESS] },
  { id: 'outer-west', position: [-18, WALL_HEIGHT / 2, 4.75], size: [WALL_THICKNESS, WALL_HEIGHT, 35.22] },
  { id: 'outer-east', position: [18, WALL_HEIGHT / 2, 4.75], size: [WALL_THICKNESS, WALL_HEIGHT, 35.22] },
  {
    id: 'outer-south-cutaway',
    position: [0, CUTAWAY_WALL_HEIGHT / 2, 22.5],
    size: [36.28, CUTAWAY_WALL_HEIGHT, WALL_THICKNESS],
    isCutaway: true,
  },

  // North Wing Partitions (Z = -3) with doorways:
  // Robotik [-13.6, -10.4], Meeting [-1.8, 1.8], Software [10.4, 13.6]
  { id: 'north-wall-1', position: [-15.73, WALL_HEIGHT / 2, -3], size: [4.26, WALL_HEIGHT, WALL_THICKNESS] },
  { id: 'north-wall-2', position: [-6.1, WALL_HEIGHT / 2, -3], size: [8.6, WALL_HEIGHT, WALL_THICKNESS] },
  { id: 'north-wall-3', position: [6.1, WALL_HEIGHT / 2, -3], size: [8.6, WALL_HEIGHT, WALL_THICKNESS] },
  { id: 'north-wall-4', position: [15.73, WALL_HEIGHT / 2, -3], size: [4.26, WALL_HEIGHT, WALL_THICKNESS] },

  // Vertical Dividers between North Rooms (Z: -12.86 to -3.14)
  { id: 'divider-robotik-meeting', position: [-6, WALL_HEIGHT / 2, -8.0], size: [WALL_THICKNESS, WALL_HEIGHT, 9.72] },
  { id: 'divider-meeting-software', position: [6, WALL_HEIGHT / 2, -8.0], size: [WALL_THICKNESS, WALL_HEIGHT, 9.72] },

  // Middle Wing North Partitions (Z = 1.5) with doorways:
  // Galeri [-13.6, -10.4], Dokumen [10.4, 13.6]
  { id: 'south-north-galeri-left', position: [-15.73, WALL_HEIGHT / 2, 1.5], size: [4.26, WALL_HEIGHT, WALL_THICKNESS] },
  { id: 'south-north-galeri-right', position: [-8.27, WALL_HEIGHT / 2, 1.5], size: [4.26, WALL_HEIGHT, WALL_THICKNESS] },
  { id: 'south-north-dokumen-left', position: [8.27, WALL_HEIGHT / 2, 1.5], size: [4.26, WALL_HEIGHT, WALL_THICKNESS] },
  { id: 'south-north-dokumen-right', position: [15.73, WALL_HEIGHT / 2, 1.5], size: [4.26, WALL_HEIGHT, WALL_THICKNESS] },

  // Vertical Dividers between Middle Rooms & Lobby Lounge (Z: 1.36 to 4.8 & 8.0 to 11.36)
  // Doorways at Z: [4.8, 8.0]
  { id: 'galeri-lobby-north', position: [-6, WALL_HEIGHT / 2, 3.08], size: [WALL_THICKNESS, WALL_HEIGHT, 3.44] },
  { id: 'galeri-lobby-south', position: [-6, WALL_HEIGHT / 2, 9.68], size: [WALL_THICKNESS, WALL_HEIGHT, 3.36] },
  { id: 'dokumen-lobby-north', position: [6, WALL_HEIGHT / 2, 3.08], size: [WALL_THICKNESS, WALL_HEIGHT, 3.44] },
  { id: 'dokumen-lobby-south', position: [6, WALL_HEIGHT / 2, 9.68], size: [WALL_THICKNESS, WALL_HEIGHT, 3.36] },

  // Workspace Hallway North Partition (Z = 11.5) with center doorway from Lobby at X: [-1.8, 1.8]
  { id: 'workspace-hall-n-left', position: [-9.83, WALL_HEIGHT / 2, 11.5], size: [16.06, WALL_HEIGHT, WALL_THICKNESS] },
  { id: 'workspace-hall-n-right', position: [9.83, WALL_HEIGHT / 2, 11.5], size: [16.06, WALL_HEIGHT, WALL_THICKNESS] },

  // Private Office Glass-Partition Front Walls (Z = 14.5) with doorways:
  // Member 1 [-13.6, -10.4], Admin [-1.8, 1.8], Member 2 [10.4, 13.6]
  { id: 'workspace-office-n-1', position: [-15.73, WALL_HEIGHT / 2, 14.5], size: [4.26, WALL_HEIGHT, WALL_THICKNESS], isGlassPartition: true },
  { id: 'workspace-office-n-2', position: [-6.1, WALL_HEIGHT / 2, 14.5], size: [8.6, WALL_HEIGHT, WALL_THICKNESS], isGlassPartition: true },
  { id: 'workspace-office-n-3', position: [6.1, WALL_HEIGHT / 2, 14.5], size: [8.6, WALL_HEIGHT, WALL_THICKNESS], isGlassPartition: true },
  { id: 'workspace-office-n-4', position: [15.73, WALL_HEIGHT / 2, 14.5], size: [4.26, WALL_HEIGHT, WALL_THICKNESS], isGlassPartition: true },

  // Vertical Dividers between Private Offices (Z: 14.64 to 22.36)
  { id: 'divider-member1-admin', position: [-6, WALL_HEIGHT / 2, 18.5], size: [WALL_THICKNESS, WALL_HEIGHT, 7.72] },
  { id: 'divider-admin-member2', position: [6, WALL_HEIGHT / 2, 18.5], size: [WALL_THICKNESS, WALL_HEIGHT, 7.72] },
];

export const FURNITURE_COLLIDERS: ColliderBox[] = [
  // Central Lobby (flanking south passage to Workspace Hallway)
  { id: 'lobby-bench-west', bounds: { minX: -5.1, maxX: -2.5, minZ: 9.0, maxZ: 10.2 } },
  { id: 'lobby-bench-east', bounds: { minX: 2.5, maxX: 5.1, minZ: 9.0, maxZ: 10.2 } },
  { id: 'lobby-planter-sw', bounds: { minX: -5.4, maxX: -4.2, minZ: 10.1, maxZ: 11.1 } },
  { id: 'lobby-planter-se', bounds: { minX: 4.2, maxX: 5.4, minZ: 10.1, maxZ: 11.1 } },

  // Ruang Meeting
  { id: 'meeting-table', bounds: { minX: -2.85, maxX: 2.85, minZ: -9.5, maxZ: -6.5 } },
  { id: 'meeting-credenza', bounds: { minX: -5.7, maxX: -4.9, minZ: -12.4, maxZ: -10.4 } },

  // Lab Robotik
  { id: 'robotik-bench-left', bounds: { minX: -15.6, maxX: -12.8, minZ: -8.6, maxZ: -7.0 } },
  { id: 'robotik-bench-right', bounds: { minX: -11.2, maxX: -8.4, minZ: -8.6, maxZ: -7.0 } },
  { id: 'robotik-cabinet', bounds: { minX: -17.65, maxX: -16.75, minZ: -12.3, maxZ: -9.8 } },

  // Lab Software
  { id: 'software-desk-left', bounds: { minX: 8.5, maxX: 11.1, minZ: -8.55, maxZ: -6.8 } },
  { id: 'software-desk-right', bounds: { minX: 12.9, maxX: 15.5, minZ: -8.55, maxZ: -6.8 } },
  { id: 'software-server-tower', bounds: { minX: 16.3, maxX: 17.5, minZ: -12.2, maxZ: -10.8 } },

  // Ruang Dokumen
  { id: 'dokumen-rack-left', bounds: { minX: 7.75, maxX: 10.25, minZ: 1.8, maxZ: 2.42 } },
  { id: 'dokumen-rack-right', bounds: { minX: 13.85, maxX: 16.35, minZ: 1.8, maxZ: 2.42 } },
  { id: 'dokumen-cabinets', bounds: { minX: 16.75, maxX: 17.85, minZ: 4.0, maxZ: 8.6 } },
  { id: 'dokumen-terminal-desk', bounds: { minX: 10.75, maxX: 12.85, minZ: 5.65, maxZ: 7.35 } },

  // Ruang Galeri Tim
  { id: 'galeri-pedestal', bounds: { minX: -12.75, maxX: -11.25, minZ: 6.05, maxZ: 7.55 } },

  // Ruang Admin
  { id: 'admin-desk', bounds: { minX: -1.45, maxX: 1.45, minZ: 18.2, maxZ: 20.1 } },
  { id: 'admin-visitor-chair', bounds: { minX: -0.4, maxX: 0.4, minZ: 16.9, maxZ: 17.6 } },
  { id: 'admin-credenza', bounds: { minX: -5.65, maxX: -4.65, minZ: 18.0, maxZ: 20.0 } },

  // Ruang Member 1
  { id: 'member1-desk', bounds: { minX: -13.15, maxX: -10.85, minZ: 18.25, maxZ: 20.0 } },
  { id: 'member1-shelf', bounds: { minX: -17.6, maxX: -16.7, minZ: 16.3, maxZ: 18.1 } },

  // Ruang Member 2
  { id: 'member2-desk', bounds: { minX: 10.85, maxX: 13.15, minZ: 18.25, maxZ: 20.0 } },
  { id: 'member2-shelf', bounds: { minX: 16.7, maxX: 17.6, minZ: 16.3, maxZ: 18.1 } },
];

const wallColliders: ColliderBox[] = WALL_SEGMENTS.map((wall) => {
  const halfW = wall.size[0] / 2;
  const halfD = wall.size[2] / 2;
  return {
    id: `wall-${wall.id}`,
    bounds: {
      minX: wall.position[0] - halfW,
      maxX: wall.position[0] + halfW,
      minZ: wall.position[2] - halfD,
      maxZ: wall.position[2] + halfD,
    },
  };
});

export const ALL_COLLIDERS: ColliderBox[] = [...wallColliders, ...FURNITURE_COLLIDERS];

export interface PrivateOfficeDoorSpec {
  slot: RoomSlot;
  label: string;
  centerX: number;
  width: number;
  openSlideX: number;
  interactPosition: [number, number, number];
  radius: number;
  collider: ColliderBox;
}

export const PRIVATE_OFFICE_DOORS: PrivateOfficeDoorSpec[] = [
  {
    slot: 'member_room_1',
    label: 'Ruang Member 1',
    centerX: -12.0,
    width: 3.2,
    openSlideX: 3.25,
    interactPosition: [-12.0, 0, 13.75],
    radius: 1.85,
    collider: {
      id: 'door-lock-member_room_1',
      bounds: { minX: -13.6, maxX: -10.4, minZ: 14.32, maxZ: 14.68 },
    },
  },
  {
    slot: 'admin_room',
    label: 'Ruang Admin',
    centerX: 0,
    width: 3.6,
    openSlideX: 3.65,
    interactPosition: [0, 0, 13.75],
    radius: 1.95,
    collider: {
      id: 'door-lock-admin_room',
      bounds: { minX: -1.8, maxX: 1.8, minZ: 14.32, maxZ: 14.68 },
    },
  },
  {
    slot: 'member_room_2',
    label: 'Ruang Member 2',
    centerX: 12.0,
    width: 3.2,
    openSlideX: -3.25,
    interactPosition: [12.0, 0, 13.75],
    radius: 1.85,
    collider: {
      id: 'door-lock-member_room_2',
      bounds: { minX: 10.4, maxX: 13.6, minZ: 14.32, maxZ: 14.68 },
    },
  },
];

export function getActiveColliders(
  unlockedRooms: Record<RoomSlot, boolean>,
  isAdmin: boolean,
): ColliderBox[] {
  if (isAdmin) {
    return ALL_COLLIDERS;
  }
  const lockedDoorColliders: ColliderBox[] = [];
  for (let i = 0; i < PRIVATE_OFFICE_DOORS.length; i += 1) {
    const door = PRIVATE_OFFICE_DOORS[i];
    if (!unlockedRooms[door.slot]) {
      lockedDoorColliders.push(door.collider);
    }
  }
  if (lockedDoorColliders.length === 0) {
    return ALL_COLLIDERS;
  }
  return [...ALL_COLLIDERS, ...lockedDoorColliders];
}

export const INTERACTION_SPOTS = {
  dokumenTerminal: { position: [11.8, 0, 6.2] as [number, number, number], radius: 2.35 },
  robotikWorkbench: { position: [-12.0, 0, -7.8] as [number, number, number], radius: 3.1 },
  softwareDesk: { position: [12.0, 0, -7.8] as [number, number, number], radius: 3.1 },
  adminDesk: { position: [0, 0, 18.8] as [number, number, number], radius: 2.9 },
  memberDesk1: { position: [-12, 0, 18.8] as [number, number, number], radius: 2.7 },
  memberDesk2: { position: [12, 0, 18.8] as [number, number, number], radius: 2.7 },
};

export const GALLERY_FRAME_SLOTS: GalleryFrameSlot[] = [
  {
    index: 0,
    position: [-17.82, 1.38, 3.6],
    rotationY: Math.PI / 2,
    interactPosition: [-16.9, 0, 3.6],
  },
  {
    index: 1,
    position: [-17.82, 1.38, 5.8],
    rotationY: Math.PI / 2,
    interactPosition: [-16.9, 0, 5.8],
  },
  {
    index: 2,
    position: [-17.82, 1.38, 8.0],
    rotationY: Math.PI / 2,
    interactPosition: [-16.9, 0, 8.0],
  },
  {
    index: 3,
    position: [-17.82, 1.38, 10.1],
    rotationY: Math.PI / 2,
    interactPosition: [-16.9, 0, 10.1],
  },
  {
    index: 4,
    position: [-15.8, 1.38, 1.68],
    rotationY: 0,
    interactPosition: [-15.8, 0, 2.55],
  },
  {
    index: 5,
    position: [-14.2, 1.38, 1.68],
    rotationY: 0,
    interactPosition: [-14.2, 0, 2.55],
  },
  {
    index: 6,
    position: [-9.2, 1.38, 1.68],
    rotationY: 0,
    interactPosition: [-9.2, 0, 2.55],
  },
  {
    index: 7,
    position: [-7.4, 1.38, 1.68],
    rotationY: 0,
    interactPosition: [-7.4, 0, 2.55],
  },
];

export interface MeetingChairSpec {
  id: string;
  label: string;
  chairPosition: [number, number, number];
  seatPosition: [number, number, number];
  standUpPosition: [number, number, number];
  rotationY: number;
}

export const MEETING_CHAIRS: MeetingChairSpec[] = [
  {
    id: 'meeting-chair-1',
    label: 'Kursi Utara 1',
    chairPosition: [-1.6, 0, -9.2],
    seatPosition: [-1.6, 0, -9.14],
    standUpPosition: [-1.6, 0, -10.05],
    rotationY: 0,
  },
  {
    id: 'meeting-chair-2',
    label: 'Kursi Utara 2',
    chairPosition: [0, 0, -9.2],
    seatPosition: [0, 0, -9.14],
    standUpPosition: [0, 0, -10.05],
    rotationY: 0,
  },
  {
    id: 'meeting-chair-3',
    label: 'Kursi Utara 3',
    chairPosition: [1.6, 0, -9.2],
    seatPosition: [1.6, 0, -9.14],
    standUpPosition: [1.6, 0, -10.05],
    rotationY: 0,
  },
  {
    id: 'meeting-chair-4',
    label: 'Kursi Selatan 1',
    chairPosition: [-1.6, 0, -6.8],
    seatPosition: [-1.6, 0, -6.86],
    standUpPosition: [-1.6, 0, -5.95],
    rotationY: Math.PI,
  },
  {
    id: 'meeting-chair-5',
    label: 'Kursi Selatan 2',
    chairPosition: [0, 0, -6.8],
    seatPosition: [0, 0, -6.86],
    standUpPosition: [0, 0, -5.95],
    rotationY: Math.PI,
  },
  {
    id: 'meeting-chair-6',
    label: 'Kursi Selatan 3',
    chairPosition: [1.6, 0, -6.8],
    seatPosition: [1.6, 0, -6.86],
    standUpPosition: [1.6, 0, -5.95],
    rotationY: Math.PI,
  },
  {
    id: 'meeting-chair-7',
    label: 'Kursi Barat',
    chairPosition: [-2.65, 0, -8.0],
    seatPosition: [-2.59, 0, -8.0],
    standUpPosition: [-3.4, 0, -8.0],
    rotationY: Math.PI / 2,
  },
  {
    id: 'meeting-chair-8',
    label: 'Kursi Timur',
    chairPosition: [2.65, 0, -8.0],
    seatPosition: [2.59, 0, -8.0],
    standUpPosition: [3.4, 0, -8.0],
    rotationY: -Math.PI / 2,
  },
];
