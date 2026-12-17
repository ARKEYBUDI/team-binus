export type RoomId =
  | 'lobby'
  | 'meeting'
  | 'dokumen'
  | 'robotik'
  | 'software'
  | 'galeri'
  | 'admin_room'
  | 'member_room_1'
  | 'member_room_2';

export type RoomSlot = 'admin_room' | 'member_room_1' | 'member_room_2';
export type MemberRoomSlot = 'member_room_1' | 'member_room_2';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';

export type UserRole = 'admin' | 'member';
export type LinkProvider = 'github' | 'gdrive' | 'notion' | 'other';
export type LabType = 'robotik' | 'software';
export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export interface AABB2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomDefinition {
  id: RoomId;
  name: string;
  subtitle: string;
  bounds: AABB2D;
  floorColor: string;
  accentColor: string;
  labelPosition: [number, number, number];
}

export interface WallSegment {
  id: string;
  position: [number, number, number];
  size: [number, number, number];
  isCutaway?: boolean;
  isGlassPartition?: boolean;
}

export interface ColliderBox {
  id: string;
  bounds: AABB2D;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface UserProfile {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  division: string;
  avatar_url: string | null;
  avatar_color: string;
  room_slot: RoomSlot | null;
  room_access_enabled: boolean;
  is_active: boolean;
}

export interface AdminUserRecord extends UserProfile {
  room_access_key: string | null;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  profile: UserProfile;
}

export interface PlayerState {
  id: string;
  userId: string;
  username: string;
  name: string;
  color: string;
  role: UserRole;
  division: string;
  avatarUrl: string | null;
  position: Vec3;
  rotationY: number;
  roomId: RoomId;
  isMoving: boolean;
  isMuted?: boolean;
  seatId?: string | null;
}

export interface RemotePlayerMeta {
  id: string;
  userId: string;
  username: string;
  name: string;
  color: string;
  role: UserRole;
  division: string;
  roomId: RoomId;
  isMuted: boolean;
  seatId?: string | null;
}

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

export interface AvatarColorOption {
  id: string;
  label: string;
  hex: string;
}

export interface WorkspaceLink {
  id: string;
  title: string;
  url: string;
  provider: LinkProvider;
  category: string;
  uploaded_by: string;
  created_at: string;
  profiles?: {
    full_name: string;
    username: string;
  };
}

export interface StorageFileItem {
  id: string;
  name: string;
  created_at?: string;
  updated_at?: string;
  metadata?: {
    size?: number;
    mimetype?: string;
  };
}

export interface LabMaterial {
  id: string;
  lab_type: LabType;
  title: string;
  description: string;
  content_markdown: string;
  resource_url: string | null;
  difficulty: DifficultyLevel;
  created_by: string;
  updated_at: string;
  profiles?: {
    full_name: string;
    username: string;
  };
}

export interface MeetingMessage {
  id: string;
  room_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  profiles?: {
    full_name: string;
    username: string;
    avatar_color?: string;
  };
}

export interface MeetingNotes {
  id?: string;
  room_id: string;
  content: string;
  updated_at?: string;
  profiles?: {
    full_name: string;
    username: string;
  };
}

export interface DeskTask {
  id: string;
  assignee_id: string;
  assigned_by: string;
  room_slot: MemberRoomSlot;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string | null;
  member_note: string | null;
  created_at: string;
  updated_at: string;
  assignee?: {
    id: string;
    full_name: string;
    username: string;
    division: string;
    avatar_color: string;
  };
  assigner?: {
    id: string;
    full_name: string;
    username: string;
  };
}

export interface GalleryFrameSlot {
  index: number;
  position: [number, number, number];
  rotationY: number;
  interactPosition: [number, number, number];
}

export interface ProximityPrompt {
  id: string;
  kind:
    | 'dokumen'
    | 'robotik'
    | 'software'
    | 'gallery_frame'
    | 'admin_desk'
    | 'member_desk_1'
    | 'member_desk_2'
    | 'room_door_locked'
    | 'room_door_denied'
    | 'meeting_chair_sit'
    | 'meeting_chair_stand';
  label: string;
  promptText: string;
  profile?: UserProfile;
  roomSlot?: RoomSlot;
  seatId?: string;
}

export type ClientWsMessage =
  | {
      type: 'move';
      payload: {
        position: Vec3;
        rotationY: number;
        roomId: RoomId;
        isMoving: boolean;
        seatId?: string | null;
      };
    }
  | {
      type: 'meeting_chat';
      payload: {
        content: string;
      };
    }
  | {
      type: 'meeting_notes_update';
      payload: {
        content: string;
      };
    }
  | {
      type: 'voice_status';
      payload: {
        isMuted: boolean;
      };
    }
  | {
      type: 'webrtc_offer' | 'webrtc_answer' | 'webrtc_ice';
      payload: {
        targetId: string;
        data: unknown;
      };
    }
  | {
      type: 'ping';
    };

export type ServerWsMessage =
  | {
      type: 'welcome';
      payload: {
        selfId: string;
        players: PlayerState[];
      };
    }
  | {
      type: 'player_joined';
      payload: {
        player: PlayerState;
      };
    }
  | {
      type: 'player_moved';
      payload: {
        id: string;
        position: Vec3;
        rotationY: number;
        roomId: RoomId;
        isMoving: boolean;
        seatId?: string | null;
      };
    }
  | {
      type: 'player_left';
      payload: {
        id: string;
      };
    }
  | {
      type: 'player_voice_updated';
      payload: {
        id: string;
        userId: string;
        isMuted: boolean;
      };
    }
  | {
      type: 'meeting_chat_message';
      payload: {
        message: MeetingMessage;
      };
    }
  | {
      type: 'meeting_notes_updated';
      payload: {
        notes: MeetingNotes;
      };
    }
  | {
      type: 'gallery_updated';
    }
  | {
      type: 'tasks_updated';
    }
  | {
      type: 'room_access_updated';
      payload?: {
        userId?: string;
        roomSlot?: RoomSlot | null;
      };
    }
  | {
      type: 'webrtc_offer' | 'webrtc_answer' | 'webrtc_ice';
      payload: {
        fromId: string;
        data: unknown;
      };
    }
  | {
      type: 'pong';
    }
  | {
      type: 'error';
      payload: {
        message: string;
      };
    };
