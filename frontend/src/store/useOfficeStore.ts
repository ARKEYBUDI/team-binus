import { create } from 'zustand';
import { SPAWN_POSITION } from '../config/officeLayout.ts';
import { supabase } from '../services/supabaseClient.ts';
import type {
  AuthSession,
  ConnectionStatus,
  DeskTask,
  MeetingMessage,
  PlayerState,
  ProximityPrompt,
  RemotePlayerMeta,
  RoomId,
  RoomSlot,
  UserProfile,
  Vec3,
} from '../types/office.ts';

export type CameraMode = 'fpp' | 'tpp';

export interface LocalAvatarState {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  lookYaw: number;
  lookPitch: number;
  eyeHeight: number;
  isMoving: boolean;
  seatId: string | null;
}

export interface RemoteAvatarTransform {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  isMoving: boolean;
  color: string;
  seatId: string | null;
}

const SESSION_STORAGE_KEY = 'virtual_office_session_v1';

interface PersistedSession {
  access_token: string;
  refresh_token: string;
  profile: UserProfile;
}

function loadSavedSession(): PersistedSession | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedSession>;
    if (
      typeof parsed.access_token === 'string' &&
      typeof parsed.refresh_token === 'string' &&
      parsed.profile &&
      typeof parsed.profile.id === 'string'
    ) {
      return parsed as PersistedSession;
    }
    return null;
  } catch {
    return null;
  }
}

function persistSession(session: PersistedSession | null): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Mutable spatial refs read at 60fps inside R3F useFrame loops
 * so movement and camera follow run without React re-render overhead.
 */
export const localAvatarRef: LocalAvatarState = {
  x: SPAWN_POSITION[0],
  y: SPAWN_POSITION[1],
  z: SPAWN_POSITION[2],
  rotationY: Math.PI,
  lookYaw: Math.PI,
  lookPitch: -0.04,
  eyeHeight: 1.52,
  isMoving: false,
  seatId: null,
};

export const remoteAvatarsRef = new Map<string, RemoteAvatarTransform>();

export type ActiveModalType =
  | null
  | 'dokumen'
  | 'admin'
  | 'gallery_profile'
  | 'admin_desk'
  | 'member_desk_1'
  | 'member_desk_2'
  | 'room_unlock';
export type ActiveSidePanelType = null | 'meeting' | 'robotik' | 'software';

function defaultUnlockedRooms(profile: UserProfile | null): Record<RoomSlot, boolean> {
  if (profile?.role === 'admin') {
    return { admin_room: true, member_room_1: true, member_room_2: true };
  }
  return { admin_room: false, member_room_1: false, member_room_2: false };
}

function isInsidePrivateRoom(roomId: RoomId): boolean {
  return roomId === 'admin_room' || roomId === 'member_room_1' || roomId === 'member_room_2';
}

interface OfficeStoreState {
  isAuthenticated: boolean;
  authInitialized: boolean;
  authNotice: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  profile: UserProfile | null;
  unlockedRooms: Record<RoomSlot, boolean>;
  unlockModalRoom: RoomSlot | null;

  selfId: string | null;
  connectionStatus: ConnectionStatus;
  currentRoomId: RoomId;
  seatedChairId: string | null;
  cameraMode: CameraMode;
  isPointerLocked: boolean;
  cameraZoom: number;
  showMinimap: boolean;
  showPresencePanel: boolean;
  remotePlayers: Record<string, RemotePlayerMeta>;

  activeModal: ActiveModalType;
  activeSidePanel: ActiveSidePanelType;
  selectedGalleryProfile: UserProfile | null;
  proximityPrompt: ProximityPrompt | null;
  galleryProfiles: UserProfile[];
  deskTasks: DeskTask[];

  meetingMessages: MeetingMessage[];
  meetingNotes: string;
  meetingNotesUpdatedBy: string;
  isMicMuted: boolean;
  isSpeakerMuted: boolean;
  voiceError: string | null;
  connectedVoicePeerIds: string[];
  needsAudioUnlock: boolean;

  setSession: (session: AuthSession) => void;
  updateOwnProfile: (profile: UserProfile) => void;
  markAuthInitialized: () => void;
  logout: (notice?: string) => void;
  clearAuthNotice: () => void;

  setConnectionStatus: (status: ConnectionStatus) => void;
  setSelfId: (id: string | null) => void;
  syncWelcomePlayers: (selfId: string, players: PlayerState[]) => void;
  upsertRemotePlayer: (player: PlayerState) => void;
  updateRemotePlayerTransform: (
    id: string,
    position: Vec3,
    rotationY: number,
    roomId: RoomId,
    isMoving: boolean,
    seatId?: string | null,
  ) => void;
  updateRemotePlayerVoice: (id: string, isMuted: boolean) => void;
  removeRemotePlayer: (id: string) => void;
  clearRemotePlayers: () => void;

  setCurrentRoom: (roomId: RoomId) => void;
  sitOnChair: (seatId: string) => void;
  standUpFromChair: () => void;
  setCameraZoom: (zoom: number) => void;
  adjustCameraZoom: (delta: number) => void;
  resetCameraZoom: () => void;
  setCameraMode: (mode: CameraMode) => void;
  toggleCameraMode: () => void;
  setPointerLocked: (locked: boolean) => void;
  toggleMinimap: () => void;
  togglePresencePanel: () => void;

  setActiveModal: (modal: ActiveModalType) => void;
  setActiveSidePanel: (panel: ActiveSidePanelType) => void;
  openGalleryProfileModal: (profile: UserProfile) => void;
  openRoomUnlockModal: (slot: RoomSlot) => void;
  unlockRoom: (slot: RoomSlot) => void;
  revokeAllUnlockedRooms: () => void;
  setProximityPrompt: (prompt: ProximityPrompt | null) => void;
  setGalleryProfiles: (profiles: UserProfile[]) => void;
  setDeskTasks: (tasks: DeskTask[]) => void;

  setMeetingMessages: (messages: MeetingMessage[]) => void;
  appendMeetingMessage: (message: MeetingMessage) => void;
  setMeetingNotes: (content: string, updatedBy?: string) => void;
  setMicMuted: (muted: boolean) => void;
  toggleMicMuted: () => boolean;
  toggleSpeakerMuted: () => boolean;
  setVoiceError: (error: string | null) => void;
  setConnectedVoicePeerIds: (ids: string[]) => void;
  setNeedsAudioUnlock: (value: boolean) => void;
}

const MIN_ZOOM = 0.65;
const MAX_ZOOM = 1.6;

function clampZoom(value: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(value.toFixed(2))));
}

const savedSession = loadSavedSession();

export const useOfficeStore = create<OfficeStoreState>((set, get) => ({
  isAuthenticated: Boolean(savedSession),
  authInitialized: !savedSession,
  authNotice: null,
  accessToken: savedSession?.access_token ?? null,
  refreshToken: savedSession?.refresh_token ?? null,
  profile: savedSession?.profile ?? null,
  unlockedRooms: defaultUnlockedRooms(savedSession?.profile ?? null),
  unlockModalRoom: null,

  selfId: null,
  connectionStatus: 'idle',
  currentRoomId: 'lobby',
  seatedChairId: null,
  cameraMode: 'fpp',
  isPointerLocked: false,
  cameraZoom: 1.0,
  showMinimap: true,
  showPresencePanel: false,
  remotePlayers: {},

  activeModal: null,
  activeSidePanel: null,
  selectedGalleryProfile: null,
  proximityPrompt: null,
  galleryProfiles: [],
  deskTasks: [],

  meetingMessages: [],
  meetingNotes: '',
  meetingNotesUpdatedBy: '',
  isMicMuted: true,
  isSpeakerMuted: false,
  voiceError: null,
  connectedVoicePeerIds: [],
  needsAudioUnlock: false,

  setSession: (session) => {
    const prev = get();
    const sameUser = prev.profile?.id === session.profile.id;
    const nextUnlocked: Record<RoomSlot, boolean> =
      session.profile.role === 'admin'
        ? { admin_room: true, member_room_1: true, member_room_2: true }
        : {
            admin_room: false,
            member_room_1:
              sameUser &&
              session.profile.room_access_enabled &&
              session.profile.room_slot === 'member_room_1'
                ? prev.unlockedRooms.member_room_1
                : false,
            member_room_2:
              sameUser &&
              session.profile.room_access_enabled &&
              session.profile.room_slot === 'member_room_2'
                ? prev.unlockedRooms.member_room_2
                : false,
          };

    persistSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      profile: session.profile,
    });
    set({
      isAuthenticated: true,
      authInitialized: true,
      authNotice: null,
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      profile: session.profile,
      unlockedRooms: nextUnlocked,
    });
  },

  updateOwnProfile: (profile) => {
    const { accessToken, refreshToken, unlockedRooms, currentRoomId, activeModal } = get();
    if (accessToken && refreshToken) {
      persistSession({ access_token: accessToken, refresh_token: refreshToken, profile });
    }
    const nextUnlocked: Record<RoomSlot, boolean> =
      profile.role === 'admin'
        ? { admin_room: true, member_room_1: true, member_room_2: true }
        : {
            admin_room: false,
            member_room_1:
              profile.room_access_enabled && profile.room_slot === 'member_room_1'
                ? unlockedRooms.member_room_1
                : false,
            member_room_2:
              profile.room_access_enabled && profile.room_slot === 'member_room_2'
                ? unlockedRooms.member_room_2
                : false,
          };

    const wasExpelled =
      profile.role !== 'admin' &&
      isInsidePrivateRoom(currentRoomId) &&
      !nextUnlocked[currentRoomId as RoomSlot];

    if (wasExpelled) {
      localAvatarRef.x = 0;
      localAvatarRef.y = 0;
      localAvatarRef.z = 13.0;
      localAvatarRef.isMoving = false;
    }

    const shouldCloseDeskModal =
      wasExpelled ||
      (profile.role !== 'admin' &&
        (activeModal === 'admin_desk' ||
          (activeModal === 'member_desk_1' && !nextUnlocked.member_room_1) ||
          (activeModal === 'member_desk_2' && !nextUnlocked.member_room_2)));

    set({
      profile,
      unlockedRooms: nextUnlocked,
      currentRoomId: wasExpelled ? 'lobby' : currentRoomId,
      activeModal: shouldCloseDeskModal ? null : activeModal,
    });
  },

  markAuthInitialized: () => set({ authInitialized: true }),

  logout: (notice) => {
    persistSession(null);
    remoteAvatarsRef.clear();
    localAvatarRef.seatId = null;
    void supabase.auth.signOut();
    set({
      isAuthenticated: false,
      authInitialized: true,
      authNotice: notice ?? null,
      accessToken: null,
      refreshToken: null,
      profile: null,
      unlockedRooms: { admin_room: false, member_room_1: false, member_room_2: false },
      unlockModalRoom: null,
      selfId: null,
      connectionStatus: 'idle',
      seatedChairId: null,
      isPointerLocked: false,
      remotePlayers: {},
      activeModal: null,
      activeSidePanel: null,
      selectedGalleryProfile: null,
      proximityPrompt: null,
      showPresencePanel: false,
      meetingMessages: [],
      deskTasks: [],
      isMicMuted: true,
      isSpeakerMuted: false,
      voiceError: null,
      connectedVoicePeerIds: [],
      needsAudioUnlock: false,
    });
  },

  clearAuthNotice: () => set({ authNotice: null }),

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setSelfId: (selfId) => set({ selfId }),

  syncWelcomePlayers: (selfId, players) => {
    remoteAvatarsRef.clear();
    const nextRemotePlayers: Record<string, RemotePlayerMeta> = {};

    for (const player of players) {
      if (player.id === selfId) {
        continue;
      }
      remoteAvatarsRef.set(player.id, {
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        rotationY: player.rotationY,
        isMoving: player.isMoving,
        color: player.color,
        seatId: player.seatId ?? null,
      });
      nextRemotePlayers[player.id] = {
        id: player.id,
        userId: player.userId,
        username: player.username,
        name: player.name,
        color: player.color,
        role: player.role,
        division: player.division,
        roomId: player.roomId,
        isMuted: player.isMuted ?? true,
        seatId: player.seatId ?? null,
      };
    }

    set({
      selfId,
      remotePlayers: nextRemotePlayers,
    });
  },

  upsertRemotePlayer: (player) => {
    if (player.id === get().selfId) {
      return;
    }
    remoteAvatarsRef.set(player.id, {
      x: player.position.x,
      y: player.position.y,
      z: player.position.z,
      rotationY: player.rotationY,
      isMoving: player.isMoving,
      color: player.color,
      seatId: player.seatId ?? null,
    });
    set((state) => ({
      remotePlayers: {
        ...state.remotePlayers,
        [player.id]: {
          id: player.id,
          userId: player.userId,
          username: player.username,
          name: player.name,
          color: player.color,
          role: player.role,
          division: player.division,
          roomId: player.roomId,
          isMuted: player.isMuted ?? true,
          seatId: player.seatId ?? null,
        },
      },
    }));
  },

  updateRemotePlayerTransform: (id, position, rotationY, roomId, isMoving, seatId = null) => {
    if (id === get().selfId) {
      return;
    }
    const existingTransform = remoteAvatarsRef.get(id);
    if (existingTransform) {
      existingTransform.x = position.x;
      existingTransform.y = position.y;
      existingTransform.z = position.z;
      existingTransform.rotationY = rotationY;
      existingTransform.isMoving = isMoving;
      existingTransform.seatId = seatId;
    }

    const existingMeta = get().remotePlayers[id];
    if (
      existingMeta &&
      (existingMeta.roomId !== roomId || (existingMeta.seatId ?? null) !== seatId)
    ) {
      set((state) => ({
        remotePlayers: {
          ...state.remotePlayers,
          [id]: {
            ...existingMeta,
            roomId,
            seatId,
          },
        },
      }));
    }
  },

  updateRemotePlayerVoice: (id, isMuted) => {
    const existingMeta = get().remotePlayers[id];
    if (!existingMeta || existingMeta.isMuted === isMuted) {
      return;
    }
    set((state) => ({
      remotePlayers: {
        ...state.remotePlayers,
        [id]: { ...existingMeta, isMuted },
      },
    }));
  },

  removeRemotePlayer: (id) => {
    remoteAvatarsRef.delete(id);
    set((state) => {
      if (!(id in state.remotePlayers)) {
        return state;
      }
      const next = { ...state.remotePlayers };
      delete next[id];
      return { remotePlayers: next };
    });
  },

  clearRemotePlayers: () => {
    remoteAvatarsRef.clear();
    set({ remotePlayers: {} });
  },

  setCurrentRoom: (roomId) => {
    const current = get().currentRoomId;
    if (current === roomId) {
      return;
    }
    let nextSidePanel = get().activeSidePanel;
    if (roomId === 'meeting') {
      nextSidePanel = 'meeting';
    } else if (roomId === 'robotik') {
      nextSidePanel = 'robotik';
    } else if (roomId === 'software') {
      nextSidePanel = 'software';
    } else {
      nextSidePanel = null;
    }
    const leavingMeeting = current === 'meeting' && roomId !== 'meeting';
    set({
      currentRoomId: roomId,
      activeSidePanel: nextSidePanel,
      ...(leavingMeeting
        ? {
            isMicMuted: true,
            voiceError: null,
            connectedVoicePeerIds: [],
            needsAudioUnlock: false,
          }
        : {}),
    });
  },

  sitOnChair: (seatId) => {
    const occupied = Object.values(get().remotePlayers).some((p) => p.seatId === seatId);
    if (occupied) {
      return;
    }
    localAvatarRef.seatId = seatId;
    localAvatarRef.isMoving = false;
    set({ seatedChairId: seatId, currentRoomId: 'meeting', activeSidePanel: 'meeting' });
  },

  standUpFromChair: () => {
    localAvatarRef.seatId = null;
    set({ seatedChairId: null });
  },

  setCameraZoom: (zoom) => set({ cameraZoom: clampZoom(zoom) }),
  adjustCameraZoom: (delta) =>
    set((state) => ({ cameraZoom: clampZoom(state.cameraZoom + delta) })),
  resetCameraZoom: () => set({ cameraZoom: 1.0 }),
  setCameraMode: (cameraMode) =>
    set((state) => ({
      cameraMode,
      isPointerLocked: cameraMode === 'fpp' ? state.isPointerLocked : false,
    })),
  toggleCameraMode: () =>
    set((state) => {
      const nextMode: CameraMode = state.cameraMode === 'fpp' ? 'tpp' : 'fpp';
      return {
        cameraMode: nextMode,
        isPointerLocked: nextMode === 'fpp' ? state.isPointerLocked : false,
      };
    }),
  setPointerLocked: (isPointerLocked) => set({ isPointerLocked }),
  toggleMinimap: () => set((state) => ({ showMinimap: !state.showMinimap })),
  togglePresencePanel: () =>
    set((state) => ({ showPresencePanel: !state.showPresencePanel })),

  setActiveModal: (activeModal) =>
    set((state) => ({
      activeModal,
      unlockModalRoom: activeModal === 'room_unlock' ? state.unlockModalRoom : null,
      isPointerLocked: activeModal !== null ? false : state.isPointerLocked,
    })),
  setActiveSidePanel: (activeSidePanel) => set({ activeSidePanel }),
  openGalleryProfileModal: (selectedGalleryProfile) =>
    set({ selectedGalleryProfile, activeModal: 'gallery_profile' }),
  openRoomUnlockModal: (unlockModalRoom) =>
    set({ unlockModalRoom, activeModal: 'room_unlock' }),
  unlockRoom: (slot) =>
    set((state) => ({
      unlockedRooms: { ...state.unlockedRooms, [slot]: true },
      activeModal: state.activeModal === 'room_unlock' ? null : state.activeModal,
      unlockModalRoom: state.activeModal === 'room_unlock' ? null : state.unlockModalRoom,
    })),
  revokeAllUnlockedRooms: () => {
    const state = get();
    if (state.profile?.role === 'admin') {
      return;
    }
    const expelled = isInsidePrivateRoom(state.currentRoomId);
    if (expelled) {
      localAvatarRef.x = 0;
      localAvatarRef.y = 0;
      localAvatarRef.z = 13.0;
      localAvatarRef.isMoving = false;
    }
    const closeModal =
      state.activeModal === 'room_unlock' ||
      state.activeModal === 'admin_desk' ||
      state.activeModal === 'member_desk_1' ||
      state.activeModal === 'member_desk_2';

    set({
      unlockedRooms: { admin_room: false, member_room_1: false, member_room_2: false },
      currentRoomId: expelled ? 'lobby' : state.currentRoomId,
      activeModal: closeModal ? null : state.activeModal,
      unlockModalRoom: null,
    });
  },

  setProximityPrompt: (prompt) => {
    const prev = get().proximityPrompt;
    if (prev?.id === prompt?.id) {
      return;
    }
    set({ proximityPrompt: prompt });
  },

  setGalleryProfiles: (galleryProfiles) => set({ galleryProfiles }),
  setDeskTasks: (deskTasks) => set({ deskTasks }),

  setMeetingMessages: (meetingMessages) => set({ meetingMessages }),
  appendMeetingMessage: (message) =>
    set((state) => {
      if (state.meetingMessages.some((m) => m.id === message.id)) {
        return state;
      }
      return { meetingMessages: [...state.meetingMessages, message] };
    }),

  setMeetingNotes: (meetingNotes, updatedBy) =>
    set({
      meetingNotes,
      meetingNotesUpdatedBy: updatedBy ?? '',
    }),

  setMicMuted: (isMicMuted) => set({ isMicMuted }),

  toggleMicMuted: () => {
    const nextMuted = !get().isMicMuted;
    set({ isMicMuted: nextMuted });
    return nextMuted;
  },

  toggleSpeakerMuted: () => {
    const nextMuted = !get().isSpeakerMuted;
    set({ isSpeakerMuted: nextMuted });
    return nextMuted;
  },

  setVoiceError: (voiceError) => set({ voiceError }),
  setConnectedVoicePeerIds: (connectedVoicePeerIds) => set({ connectedVoicePeerIds }),
  setNeedsAudioUnlock: (needsAudioUnlock) => set({ needsAudioUnlock }),
}));
