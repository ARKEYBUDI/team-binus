import { broadcastOfficeEvent } from '../hooks/useMultiplayerSocket.ts';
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
import { supabase, SYNTHETIC_EMAIL_DOMAIN } from './supabaseClient.ts';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function validateHttpUrl(rawUrl: string | null | undefined): string | null {
  if (rawUrl === undefined || rawUrl === null) {
    return null;
  }
  const cleaned = rawUrl.trim();
  if (!cleaned) {
    return null;
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new ApiError(422, 'URL harus diawali http:// atau https://.');
    }
    return cleaned;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(422, 'Format URL tidak valid.');
  }
}

function sanitizeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() || 'file';
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+|[._]+$/g, '');
  return cleaned || 'document.bin';
}

async function parseEdgeFunctionError(
  error: unknown,
  fallback: string,
): Promise<ApiError> {
  if (error && typeof error === 'object') {
    const errObj = error as { message?: string; context?: unknown };
    if (errObj.context instanceof Response) {
      const status = errObj.context.status || 400;
      try {
        const body = (await errObj.context.clone().json()) as {
          detail?: unknown;
          message?: unknown;
          error?: unknown;
        };
        const msg =
          (typeof body.detail === 'string' && body.detail) ||
          (typeof body.message === 'string' && body.message) ||
          (typeof body.error === 'string' && body.error) ||
          errObj.message ||
          fallback;
        if (status === 401) {
          useOfficeStore.getState().logout('Sesi login telah berakhir. Silakan masuk kembali.');
        }
        return new ApiError(status, msg);
      } catch {
        return new ApiError(status, errObj.message || fallback);
      }
    }
    if (typeof errObj.message === 'string' && errObj.message.trim()) {
      return new ApiError(400, errObj.message);
    }
  }
  return new ApiError(500, fallback);
}

function handlePostgrestError(
  error: { message: string; code?: string } | null,
  fallback: string,
): never {
  const msg = error?.message || fallback;
  if (
    msg.toLowerCase().includes('jwt') ||
    msg.toLowerCase().includes('not authenticated') ||
    error?.code === 'PGRST301'
  ) {
    useOfficeStore.getState().logout('Sesi login telah berakhir. Silakan masuk kembali.');
    throw new ApiError(401, 'Session expired.');
  }
  throw new ApiError(400, msg);
}

async function getCurrentUserId(): Promise<string> {
  const storeProfileId = useOfficeStore.getState().profile?.id;
  if (storeProfileId) {
    return storeProfileId;
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new ApiError(401, 'Sesi login tidak valid.');
  }
  return data.user.id;
}

const TASK_SELECT =
  '*, assignee:profiles!desk_tasks_assignee_id_fkey(id,full_name,username,division,avatar_color), assigner:profiles!desk_tasks_assigned_by_fkey(id,full_name,username)';

export const authApi = {
  async login(username: string, password: string): Promise<AuthSession> {
    const cleaned = username.trim().toLowerCase();
    const email = `${cleaned}@${SYNTHETIC_EMAIL_DOMAIN}`;

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session || !data.user) {
      throw new ApiError(401, error?.message || 'Username atau password salah.');
    }

    const { data: profile, error: profError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profError || !profile) {
      await supabase.auth.signOut();
      throw new ApiError(403, 'Profil pengguna tidak ditemukan.');
    }

    if (!profile.is_active) {
      await supabase.auth.signOut();
      throw new ApiError(403, 'Account has been deactivated by an administrator.');
    }

    return {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in ?? 3600,
      profile: profile as UserProfile,
    };
  },

  async me(): Promise<UserProfile> {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr || !sessionData.session) {
      throw new ApiError(401, 'Session expired.');
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      throw new ApiError(401, 'Session expired.');
    }

    const { data: profile, error: profError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (profError || !profile || !profile.is_active) {
      await supabase.auth.signOut();
      useOfficeStore
        .getState()
        .logout('Account has been deactivated by an administrator.');
      throw new ApiError(403, 'Account has been deactivated by an administrator.');
    }

    useOfficeStore.getState().setSession({
      access_token: sessionData.session.access_token,
      refresh_token: sessionData.session.refresh_token,
      expires_in: sessionData.session.expires_in ?? 3600,
      profile: profile as UserProfile,
    });

    return profile as UserProfile;
  },
};

export const roomsApi = {
  async unlock(
    roomSlot: RoomSlot,
    accessKey: string,
  ): Promise<{ room_slot: RoomSlot; unlocked: boolean }> {
    const { data, error } = await supabase.functions.invoke('room-unlock', {
      body: { room_slot: roomSlot, access_key: accessKey },
    });
    if (error) {
      throw await parseEdgeFunctionError(error, 'Kunci akses ruangan tidak valid.');
    }
    return data as { room_slot: RoomSlot; unlocked: boolean };
  },
};

export const adminApi = {
  async listUsers(): Promise<AdminUserRecord[]> {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: { action: 'list' },
    });
    if (error) {
      throw await parseEdgeFunctionError(error, 'Gagal memuat daftar pengguna.');
    }
    return data as AdminUserRecord[];
  },

  async createUser(payload: {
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
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: { action: 'create', ...payload },
    });
    if (error) {
      throw await parseEdgeFunctionError(error, 'Gagal membuat akun baru.');
    }
    const created = data as AdminUserRecord;
    broadcastOfficeEvent('gallery_updated');
    broadcastOfficeEvent('room_access_updated', {
      userId: created.id,
      roomSlot: created.room_slot,
    });
    return created;
  },

  async updateUser(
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
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: { action: 'update', user_id: userId, ...payload },
    });
    if (error) {
      throw await parseEdgeFunctionError(error, 'Gagal memperbarui akun.');
    }
    const updated = data as AdminUserRecord;
    broadcastOfficeEvent('gallery_updated');
    broadcastOfficeEvent('room_access_updated', {
      userId,
      roomSlot: updated.room_slot,
    });
    return updated;
  },

  async resetPassword(userId: string, password: string): Promise<{ status: string }> {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: { action: 'reset_password', user_id: userId, password },
    });
    if (error) {
      throw await parseEdgeFunctionError(error, 'Gagal mereset password.');
    }
    return data as { status: string };
  },

  async uploadAvatar(userId: string, file: File): Promise<UserProfile> {
    const formData = new FormData();
    formData.append('action', 'upload_avatar');
    formData.append('user_id', userId);
    formData.append('file', file);
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: formData,
    });
    if (error) {
      throw await parseEdgeFunctionError(error, 'Gagal mengunggah foto profil.');
    }
    broadcastOfficeEvent('gallery_updated');
    return data as UserProfile;
  },
};

export const galleryApi = {
  async listProfiles(): Promise<UserProfile[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('is_active', true)
      .order('full_name', { ascending: true });
    if (error) handlePostgrestError(error, 'Gagal memuat galeri profil tim.');
    return (data ?? []) as UserProfile[];
  },
};

export const linksApi = {
  async list(provider?: LinkProvider | 'all', search?: string): Promise<WorkspaceLink[]> {
    let query = supabase
      .from('workspace_links')
      .select('*, profiles(full_name, username)')
      .order('created_at', { ascending: false });

    if (provider && provider !== 'all') {
      query = query.eq('provider', provider);
    }

    const { data, error } = await query;
    if (error) handlePostgrestError(error, 'Gagal memuat daftar tautan.');

    let rows = (data ?? []) as WorkspaceLink[];
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.url.toLowerCase().includes(q),
      );
    }
    return rows;
  },

  async create(payload: {
    title: string;
    url: string;
    provider: LinkProvider;
    category: string;
  }): Promise<WorkspaceLink> {
    const cleanUrl = validateHttpUrl(payload.url);
    if (!cleanUrl) {
      throw new ApiError(422, 'URL wajib diisi.');
    }
    const userId = await getCurrentUserId();
    const { data, error } = await supabase
      .from('workspace_links')
      .insert({
        title: payload.title.trim(),
        url: cleanUrl,
        provider: payload.provider,
        category: payload.category.trim() || 'General',
        uploaded_by: userId,
      })
      .select('*, profiles(full_name, username)')
      .single();

    if (error) handlePostgrestError(error, 'Gagal menambahkan tautan.');
    return data as WorkspaceLink;
  },

  async remove(linkId: string): Promise<{ status: string }> {
    const { error } = await supabase.from('workspace_links').delete().eq('id', linkId);
    if (error) handlePostgrestError(error, 'Gagal menghapus tautan.');
    return { status: 'deleted' };
  },
};

export const filesApi = {
  async list(): Promise<StorageFileItem[]> {
    const { data, error } = await supabase.storage.from('workspace-files').list('', {
      limit: 100,
      offset: 0,
      sortBy: { column: 'created_at', order: 'desc' },
    });
    if (error) throw new ApiError(400, error.message);
    return (data ?? []).filter(
      (item) => Boolean(item.name && item.id),
    ) as unknown as StorageFileItem[];
  },

  async upload(file: File): Promise<unknown> {
    if (file.size > 15 * 1024 * 1024) {
      throw new ApiError(413, 'Ukuran file maksimal 15MB.');
    }
    const cleanName = sanitizeFilename(file.name);
    const objectName = `${Date.now()}_${cleanName}`;
    const { data, error } = await supabase.storage
      .from('workspace-files')
      .upload(objectName, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: true,
      });
    if (error) throw new ApiError(400, error.message);
    return { name: objectName, path: data.path };
  },

  async download(fileName: string): Promise<void> {
    const { data, error } = await supabase.storage
      .from('workspace-files')
      .download(fileName);
    if (error || !data) {
      throw new ApiError(400, error?.message || 'Gagal mengunduh file.');
    }
    const objectUrl = window.URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(objectUrl);
  },

  async remove(fileName: string): Promise<{ status: string }> {
    const { error } = await supabase.storage.from('workspace-files').remove([fileName]);
    if (error) throw new ApiError(400, error.message);
    return { status: 'deleted' };
  },
};

export const materialsApi = {
  async list(labType: LabType): Promise<LabMaterial[]> {
    const { data, error } = await supabase
      .from('lab_materials')
      .select('*, profiles(full_name, username)')
      .eq('lab_type', labType)
      .order('updated_at', { ascending: false });
    if (error) handlePostgrestError(error, 'Gagal memuat materi lab.');
    return (data ?? []) as LabMaterial[];
  },

  async create(payload: {
    lab_type: LabType;
    title: string;
    description: string;
    content_markdown: string;
    resource_url?: string | null;
    difficulty: DifficultyLevel;
  }): Promise<LabMaterial> {
    const cleanUrl = validateHttpUrl(payload.resource_url);
    const userId = await getCurrentUserId();
    const { data, error } = await supabase
      .from('lab_materials')
      .insert({
        lab_type: payload.lab_type,
        title: payload.title.trim(),
        description: payload.description.trim(),
        content_markdown: payload.content_markdown,
        resource_url: cleanUrl,
        difficulty: payload.difficulty,
        created_by: userId,
      })
      .select('*, profiles(full_name, username)')
      .single();
    if (error) handlePostgrestError(error, 'Gagal membuat materi.');
    return data as LabMaterial;
  },

  async update(
    materialId: string,
    payload: Partial<{
      title: string;
      description: string;
      content_markdown: string;
      resource_url: string | null;
      difficulty: DifficultyLevel;
    }>,
  ): Promise<LabMaterial> {
    const updates: Record<string, unknown> = { ...payload };
    if ('resource_url' in payload) {
      updates.resource_url = validateHttpUrl(payload.resource_url);
    }
    const { data, error } = await supabase
      .from('lab_materials')
      .update(updates)
      .eq('id', materialId)
      .select('*, profiles(full_name, username)')
      .single();
    if (error) handlePostgrestError(error, 'Gagal memperbarui materi.');
    return data as LabMaterial;
  },

  async remove(materialId: string): Promise<{ status: string }> {
    const { error } = await supabase.from('lab_materials').delete().eq('id', materialId);
    if (error) handlePostgrestError(error, 'Gagal menghapus materi.');
    return { status: 'deleted' };
  },
};

export const meetingApi = {
  async listMessages(): Promise<MeetingMessage[]> {
    const { data, error } = await supabase
      .from('meeting_messages')
      .select('*, profiles(full_name, username, avatar_color)')
      .eq('room_id', 'meeting')
      .order('created_at', { ascending: true })
      .limit(80);
    if (error) handlePostgrestError(error, 'Gagal memuat pesan meeting.');
    return (data ?? []) as MeetingMessage[];
  },

  async postMessage(content: string): Promise<MeetingMessage> {
    const userId = await getCurrentUserId();
    const { data, error } = await supabase
      .from('meeting_messages')
      .insert({
        room_id: 'meeting',
        sender_id: userId,
        content: content.trim(),
      })
      .select('*, profiles(full_name, username, avatar_color)')
      .single();
    if (error) handlePostgrestError(error, 'Gagal mengirim pesan meeting.');
    return data as MeetingMessage;
  },

  async getNotes(): Promise<MeetingNotes> {
    const { data, error } = await supabase
      .from('meeting_notes')
      .select('*, profiles(full_name, username)')
      .eq('room_id', 'meeting')
      .maybeSingle();
    if (error) handlePostgrestError(error, 'Gagal memuat catatan meeting.');
    return (
      (data as MeetingNotes | null) ?? {
        room_id: 'meeting',
        content: '',
      }
    );
  },

  async saveNotes(content: string): Promise<MeetingNotes> {
    const userId = await getCurrentUserId();
    const { data, error } = await supabase
      .from('meeting_notes')
      .upsert(
        {
          room_id: 'meeting',
          sender_id: userId,
          content,
        },
        { onConflict: 'room_id' },
      )
      .select('*, profiles(full_name, username)')
      .single();
    if (error) handlePostgrestError(error, 'Gagal menyimpan catatan meeting.');
    const saved = data as MeetingNotes;
    broadcastOfficeEvent('meeting_notes_updated', { notes: saved });
    return saved;
  },
};

export const tasksApi = {
  async list(roomSlot?: MemberRoomSlot): Promise<DeskTask[]> {
    const profile = useOfficeStore.getState().profile;
    if (profile && profile.role !== 'admin') {
      if (
        !profile.room_access_enabled ||
        (profile.room_slot !== 'member_room_1' && profile.room_slot !== 'member_room_2')
      ) {
        throw new ApiError(
          403,
          'Izin akses ruang kerja dan tugas Anda sedang dinonaktifkan oleh admin.',
        );
      }
      if (roomSlot && roomSlot !== profile.room_slot) {
        throw new ApiError(403, 'Anda hanya dapat mengakses tugas di ruangan Anda sendiri.');
      }
    }

    let query = supabase
      .from('desk_tasks')
      .select(TASK_SELECT)
      .order('created_at', { ascending: false });

    if (roomSlot) {
      query = query.eq('room_slot', roomSlot);
    }

    const { data, error } = await query;
    if (error) handlePostgrestError(error, 'Gagal memuat daftar tugas meja.');
    return (data ?? []) as DeskTask[];
  },

  async create(payload: {
    assignee_id: string;
    room_slot: MemberRoomSlot;
    title: string;
    description: string;
    priority: TaskPriority;
    due_date?: string | null;
  }): Promise<DeskTask> {
    const userId = await getCurrentUserId();
    const { data, error } = await supabase
      .from('desk_tasks')
      .insert({
        assignee_id: payload.assignee_id,
        assigned_by: userId,
        room_slot: payload.room_slot,
        title: payload.title.trim(),
        description: payload.description.trim(),
        priority: payload.priority,
        due_date: payload.due_date?.trim() || null,
      })
      .select(TASK_SELECT)
      .single();
    if (error) handlePostgrestError(error, 'Gagal membuat tugas meja.');
    broadcastOfficeEvent('tasks_updated');
    return data as DeskTask;
  },

  async update(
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
    const { data, error } = await supabase
      .from('desk_tasks')
      .update(payload)
      .eq('id', taskId)
      .select(TASK_SELECT)
      .single();
    if (error) handlePostgrestError(error, 'Gagal memperbarui tugas meja.');
    broadcastOfficeEvent('tasks_updated');
    return data as DeskTask;
  },

  async remove(taskId: string): Promise<{ status: string }> {
    const { error } = await supabase.from('desk_tasks').delete().eq('id', taskId);
    if (error) handlePostgrestError(error, 'Gagal menghapus tugas meja.');
    broadcastOfficeEvent('tasks_updated');
    return { status: 'deleted' };
  },
};
