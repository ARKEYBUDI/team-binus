import { useOfficeStore } from '../store/useOfficeStore.ts';
import type {
  AdminUserRecord,
  AuthSession,
  DeskTask,
  DifficultyLevel,
  LabMaterial,
  LabType,
  LinkProvider,
  MeetingMessage,
  MeetingNotes,
  MemberRoomSlot,
  RoomSlot,
  StorageFileItem,
  TaskPriority,
  TaskStatus,
  UserProfile,
  UserRole,
  WorkspaceLink,
} from '../types/office.ts';

export const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/$/, '') ||
  'http://127.0.0.1:8000';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function parseErrorDetail(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: unknown };
    if (typeof data.detail === 'string' && data.detail.trim()) {
      return data.detail;
    }
  } catch {
    // ignore JSON parse failure
  }
  return `Request failed (${response.status})`;
}

async function requestWithAuth<T>(
  path: string,
  options: RequestInit = {},
  retryOnUnauthorized = true,
): Promise<T> {
  const store = useOfficeStore.getState();
  const headers = new Headers(options.headers);
  if (store.accessToken) {
    headers.set('Authorization', `Bearer ${store.accessToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401 && retryOnUnauthorized && store.refreshToken) {
    const refreshed = await tryRefreshSession(store.refreshToken);
    if (refreshed) {
      return requestWithAuth<T>(path, options, false);
    }
    useOfficeStore.getState().logout('Sesi login telah berakhir. Silakan masuk kembali.');
    throw new ApiError(401, 'Session expired.');
  }

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    if (response.status === 403 && detail.toLowerCase().includes('deactivated')) {
      useOfficeStore.getState().logout(detail);
    }
    throw new ApiError(response.status, detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

async function tryRefreshSession(refreshToken: string): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!response.ok) {
      return false;
    }
    const session = (await response.json()) as AuthSession;
    useOfficeStore.getState().setSession(session);
    return true;
  } catch {
    return false;
  }
}

export const authApi = {
  async login(username: string, password: string): Promise<AuthSession> {
    const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!response.ok) {
      const detail = await parseErrorDetail(response);
      throw new ApiError(response.status, detail);
    }
    return (await response.json()) as AuthSession;
  },

  me(): Promise<UserProfile> {
    return requestWithAuth<UserProfile>('/api/auth/me');
  },
};

export const roomsApi = {
  unlock(
    roomSlot: RoomSlot,
    accessKey: string,
  ): Promise<{ room_slot: RoomSlot; unlocked: boolean }> {
    return requestWithAuth<{ room_slot: RoomSlot; unlocked: boolean }>('/api/rooms/unlock', {
      method: 'POST',
      body: JSON.stringify({ room_slot: roomSlot, access_key: accessKey }),
    });
  },
};

export const adminApi = {
  listUsers(): Promise<AdminUserRecord[]> {
    return requestWithAuth<AdminUserRecord[]>('/api/admin/users');
  },

  createUser(payload: {
    username: string;
    password: string;
    full_name: string;
    role: UserRole;
    division: string;
    avatar_color: string;
    room_slot?: RoomSlot | null;
    room_access_enabled?: boolean;
    room_access_key?: string;
  }): Promise<AdminUserRecord> {
    return requestWithAuth<AdminUserRecord>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateUser(
    userId: string,
    payload: Partial<{
      full_name: string;
      role: UserRole;
      division: string;
      avatar_color: string;
      room_slot: RoomSlot | null;
      room_access_enabled: boolean;
      room_access_key: string;
      is_active: boolean;
    }>,
  ): Promise<AdminUserRecord> {
    return requestWithAuth<AdminUserRecord>(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  resetPassword(userId: string, password: string): Promise<{ status: string }> {
    return requestWithAuth<{ status: string }>(
      `/api/admin/users/${encodeURIComponent(userId)}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify({ password }),
      },
    );
  },

  uploadAvatar(userId: string, file: File): Promise<UserProfile> {
    const formData = new FormData();
    formData.append('file', file);
    return requestWithAuth<UserProfile>(
      `/api/admin/users/${encodeURIComponent(userId)}/avatar`,
      {
        method: 'POST',
        body: formData,
      },
    );
  },
};

export const galleryApi = {
  listProfiles(): Promise<UserProfile[]> {
    return requestWithAuth<UserProfile[]>('/api/gallery/profiles');
  },
};

export const linksApi = {
  list(provider?: LinkProvider | 'all', search?: string): Promise<WorkspaceLink[]> {
    const params = new URLSearchParams();
    if (provider && provider !== 'all') params.set('provider', provider);
    if (search && search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    return requestWithAuth<WorkspaceLink[]>(`/api/links${qs ? `?${qs}` : ''}`);
  },

  create(payload: {
    title: string;
    url: string;
    provider: LinkProvider;
    category: string;
  }): Promise<WorkspaceLink> {
    return requestWithAuth<WorkspaceLink>('/api/links', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  remove(linkId: string): Promise<{ status: string }> {
    return requestWithAuth<{ status: string }>(`/api/links/${encodeURIComponent(linkId)}`, {
      method: 'DELETE',
    });
  },
};

export const filesApi = {
  list(): Promise<StorageFileItem[]> {
    return requestWithAuth<StorageFileItem[]>('/api/files');
  },

  upload(file: File): Promise<unknown> {
    const formData = new FormData();
    formData.append('file', file);
    return requestWithAuth<unknown>('/api/files/upload', {
      method: 'POST',
      body: formData,
    });
  },

  async download(fileName: string): Promise<void> {
    const store = useOfficeStore.getState();
    const response = await fetch(
      `${API_BASE_URL}/api/files/download/${encodeURIComponent(fileName)}`,
      {
        headers: {
          Authorization: `Bearer ${store.accessToken ?? ''}`,
        },
      },
    );
    if (!response.ok) {
      throw new ApiError(response.status, await parseErrorDetail(response));
    }
    const blob = await response.blob();
    const objectUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(objectUrl);
  },

  remove(fileName: string): Promise<{ status: string }> {
    return requestWithAuth<{ status: string }>(`/api/files/${encodeURIComponent(fileName)}`, {
      method: 'DELETE',
    });
  },
};

export const materialsApi = {
  list(labType: LabType): Promise<LabMaterial[]> {
    return requestWithAuth<LabMaterial[]>(`/api/materials?lab_type=${labType}`);
  },

  create(payload: {
    lab_type: LabType;
    title: string;
    description: string;
    content_markdown: string;
    resource_url?: string | null;
    difficulty: DifficultyLevel;
  }): Promise<LabMaterial> {
    return requestWithAuth<LabMaterial>('/api/materials', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update(
    materialId: string,
    payload: Partial<{
      title: string;
      description: string;
      content_markdown: string;
      resource_url: string | null;
      difficulty: DifficultyLevel;
    }>,
  ): Promise<LabMaterial> {
    return requestWithAuth<LabMaterial>(
      `/api/materials/${encodeURIComponent(materialId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  remove(materialId: string): Promise<{ status: string }> {
    return requestWithAuth<{ status: string }>(
      `/api/materials/${encodeURIComponent(materialId)}`,
      { method: 'DELETE' },
    );
  },
};

export const meetingApi = {
  listMessages(): Promise<MeetingMessage[]> {
    return requestWithAuth<MeetingMessage[]>('/api/meeting/messages');
  },

  postMessage(content: string): Promise<MeetingMessage> {
    return requestWithAuth<MeetingMessage>('/api/meeting/messages', {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  },

  getNotes(): Promise<MeetingNotes> {
    return requestWithAuth<MeetingNotes>('/api/meeting/notes');
  },

  saveNotes(content: string): Promise<MeetingNotes> {
    return requestWithAuth<MeetingNotes>('/api/meeting/notes', {
      method: 'PUT',
      body: JSON.stringify({ content }),
    });
  },
};

export const tasksApi = {
  list(roomSlot?: MemberRoomSlot): Promise<DeskTask[]> {
    const qs = roomSlot ? `?room_slot=${roomSlot}` : '';
    return requestWithAuth<DeskTask[]>(`/api/tasks${qs}`);
  },

  create(payload: {
    assignee_id: string;
    room_slot: MemberRoomSlot;
    title: string;
    description: string;
    priority: TaskPriority;
    due_date?: string | null;
  }): Promise<DeskTask> {
    return requestWithAuth<DeskTask>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update(
    taskId: string,
    payload: Partial<{
      assignee_id: string;
      room_slot: MemberRoomSlot;
      title: string;
      description: string;
      priority: TaskPriority;
      status: TaskStatus;
      due_date: string | null;
      member_note: string | null;
    }>,
  ): Promise<DeskTask> {
    return requestWithAuth<DeskTask>(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  remove(taskId: string): Promise<{ status: string }> {
    return requestWithAuth<{ status: string }>(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    });
  },
};
