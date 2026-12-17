import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LockOpen,
  RefreshCw,
  Shield,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { AVATAR_COLOR_OPTIONS } from '../../config/officeLayout.ts';
import { adminApi, galleryApi } from '../../services/api.ts';
import { useOfficeStore } from '../../store/useOfficeStore.ts';
import type { AdminUserRecord, RoomSlot, UserRole } from '../../types/office.ts';

function generateDraftRoomKey(slot: RoomSlot): string {
  const prefix = slot === 'member_room_1' ? 'RM1' : slot === 'member_room_2' ? 'RM2' : 'ADM';
  const bytes = new Uint8Array(4);
  window.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${prefix}-${hex}`;
}

export function AdminPanelModal() {
  const activeModal = useOfficeStore((state) => state.activeModal);
  const currentProfile = useOfficeStore((state) => state.profile);
  const setActiveModal = useOfficeStore((state) => state.setActiveModal);
  const setGalleryProfiles = useOfficeStore((state) => state.setGalleryProfiles);
  const updateOwnProfile = useOfficeStore((state) => state.updateOwnProfile);

  const [tab, setTab] = useState<'users' | 'create'>('users');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);

  // Create user state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [division, setDivision] = useState('Robotik');
  const [role, setRole] = useState<UserRole>('member');
  const [roomSlot, setRoomSlot] = useState<RoomSlot | ''>('');
  const [roomAccessEnabled, setRoomAccessEnabled] = useState(true);
  const [roomAccessKey, setRoomAccessKey] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLOR_OPTIONS[0].hex);

  // Reset password state
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  const isOpen = activeModal === 'admin' && currentProfile?.role === 'admin';

  const refreshGallery = async () => {
    try {
      const profiles = await galleryApi.listProfiles();
      setGalleryProfiles(profiles);
    } catch {
      // ignore gallery refresh error
    }
  };

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await adminApi.listUsers();
      setUsers(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadUsers();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, setActiveModal]);

  if (!isOpen) {
    return null;
  }

  const handleCreateUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const created = await adminApi.createUser({
        username: username.trim().toLowerCase(),
        password,
        full_name: fullName.trim(),
        division: division.trim(),
        role,
        avatar_color: avatarColor,
        room_slot: roomSlot || null,
        room_access_enabled: roomAccessEnabled,
        room_access_key: roomAccessKey.trim() ? roomAccessKey.trim().toUpperCase() : undefined,
      });
      setUsers((prev) => [created, ...prev]);
      setUsername('');
      setPassword('');
      setFullName('');
      setRoomSlot('');
      setRoomAccessEnabled(true);
      setRoomAccessKey('');
      setTab('users');
      setNotice(
        created.room_access_key
          ? `Akun @${created.username} dibuat (Kunci: ${created.room_access_key}).`
          : `Akun @${created.username} berhasil dibuat.`,
      );
      await loadUsers();
      await refreshGallery();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun baru.');
    }
  };

  const handleToggleActive = async (target: AdminUserRecord) => {
    setError(null);
    setNotice(null);
    try {
      const updated = await adminApi.updateUser(target.id, {
        is_active: !target.is_active,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(
        updated.is_active
          ? `Akun @${updated.username} diaktifkan kembali.`
          : `Akun @${updated.username} dinonaktifkan.`,
      );
      await refreshGallery();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status akun.');
    }
  };

  const handleToggleRoomAccess = async (target: AdminUserRecord) => {
    setError(null);
    setNotice(null);
    try {
      const updated = await adminApi.updateUser(target.id, {
        room_access_enabled: !target.room_access_enabled,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(
        updated.room_access_enabled
          ? `Izin akses ruangan @${updated.username} diaktifkan.`
          : `Izin akses ruangan @${updated.username} dicabut.`,
      );
      await refreshGallery();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah izin akses ruangan.');
    }
  };

  const handleRegenerateKey = async (target: AdminUserRecord) => {
    if (!target.room_slot || target.room_slot === 'admin_room') return;
    setError(null);
    setNotice(null);
    try {
      const newKey = generateDraftRoomKey(target.room_slot);
      const updated = await adminApi.updateUser(target.id, {
        room_access_key: newKey,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(`Kunci baru untuk @${updated.username}: ${updated.room_access_key}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui kunci ruangan.');
    }
  };

  const handleCopyKey = async (userId: string, key: string) => {
    try {
      await window.navigator.clipboard.writeText(key);
      setCopiedUserId(userId);
      window.setTimeout(() => {
        setCopiedUserId((prev) => (prev === userId ? null : prev));
      }, 1500);
    } catch {
      setNotice(`Kunci ruangan: ${key}`);
    }
  };

  const handleResetPasswordSubmit = async (userId: string) => {
    if (resetPasswordValue.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await adminApi.resetPassword(userId, resetPasswordValue);
      setResetTargetId(null);
      setResetPasswordValue('');
      setNotice('Password pengguna berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mereset password.');
    }
  };

  const handleAvatarUpload = async (
    userId: string,
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      const updated = await adminApi.uploadAvatar(userId, file);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)));
      if (updated.id === currentProfile?.id) {
        updateOwnProfile(updated);
      }
      setNotice(`Foto profil @${updated.username} diperbarui untuk Galeri Tim.`);
      await refreshGallery();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah foto profil.');
    } finally {
      event.target.value = '';
    }
  };

  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          setActiveModal(null);
        }
      }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#141417]/75 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
    >
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col rounded-xl border border-[#2E2E34] bg-[#18181B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2E2E34] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2E2E34] bg-[#202024] text-[#529970]">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="admin-panel-title" className="text-sm font-semibold text-[#F4F4F5]">
                Admin Access & User Provisioning
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                Kelola akun anggota, reset password, nonaktifkan akses, dan unggah foto galeri
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label="Tutup panel admin"
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#202024] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-[#2E2E34] px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'users'
                ? 'bg-[#3F7D58] text-[#F4F4F5]'
                : 'bg-[#202024] text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Team Accounts ({users.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'create'
                ? 'bg-[#3F7D58] text-[#F4F4F5]'
                : 'bg-[#202024] text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create Account</span>
          </button>
        </div>

        {error && (
          <div className="border-b border-[#7F3A3A] bg-[#2A1C1C] px-5 py-2 text-xs text-[#F2B8B5]">
            {error}
          </div>
        )}
        {notice && (
          <div className="border-b border-[#3F7D58]/50 bg-[#3F7D58]/15 px-5 py-2 text-xs text-[#A7E0BD]">
            {notice}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'create' ? (
            <form onSubmit={handleCreateUser} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                  Username
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={24}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="e.g. nadia.robotics"
                  className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                  Initial Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="e.g. Nadia Kusuma"
                  className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                  Division
                </label>
                <input
                  type="text"
                  required
                  value={division}
                  onChange={(event) => setDivision(event.target.value)}
                  placeholder="e.g. Robotik / Software"
                  className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                  Role
                </label>
                <select
                  value={role}
                  onChange={(event) => setRole(event.target.value as UserRole)}
                  className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                  Private Office Room Slot
                </label>
                <select
                  value={roomSlot}
                  onChange={(event) => {
                    const next = event.target.value as RoomSlot | '';
                    setRoomSlot(next);
                    if (next === 'member_room_1' || next === 'member_room_2') {
                      setRoomAccessKey(generateDraftRoomKey(next));
                    } else {
                      setRoomAccessKey('');
                    }
                  }}
                  className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                >
                  <option value="">Unassigned</option>
                  <option value="admin_room">Ruang Admin</option>
                  <option value="member_room_1">Ruang Member 1</option>
                  <option value="member_room_2">Ruang Member 2</option>
                </select>
              </div>
              {(roomSlot === 'member_room_1' || roomSlot === 'member_room_2') && (
                <div className="sm:col-span-2 grid grid-cols-1 gap-3 rounded-lg border border-[#2E2E34] bg-[#202024]/60 p-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                      Kunci Akses Ruangan
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        minLength={4}
                        maxLength={48}
                        value={roomAccessKey}
                        onChange={(event) =>
                          setRoomAccessKey(event.target.value.toUpperCase())
                        }
                        placeholder="Otomatis jika dikosongkan"
                        className="flex-1 rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-1.5 font-mono text-xs uppercase text-[#F4F4F5] outline-none focus:border-[#529970]"
                      />
                      <button
                        type="button"
                        onClick={() => setRoomAccessKey(generateDraftRoomKey(roomSlot))}
                        className="flex items-center gap-1 rounded-lg border border-[#2E2E34] bg-[#18181B] px-2.5 py-1.5 text-[11px] text-[#A1A1AA] hover:border-[#529970] hover:text-[#F4F4F5]"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        <span>Generate</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#F4F4F5]">
                      <input
                        type="checkbox"
                        checked={roomAccessEnabled}
                        onChange={(event) => setRoomAccessEnabled(event.target.checked)}
                        className="h-4 w-4 accent-[#3F7D58]"
                      />
                      <span>Izin akses pintu ruangan langsung aktif</span>
                    </label>
                  </div>
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                  Avatar Color
                </label>
                <div className="flex items-center gap-2 pt-1">
                  {AVATAR_COLOR_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAvatarColor(opt.hex)}
                      aria-label={opt.label}
                      className={`h-7 w-7 rounded-md border ${
                        avatarColor === opt.hex
                          ? 'border-[#F4F4F5] ring-2 ring-[#529970]'
                          : 'border-[#2E2E34]'
                      }`}
                      style={{ backgroundColor: opt.hex }}
                    />
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#3F7D58] py-2.5 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970]"
                >
                  Create Team Account
                </button>
              </div>
            </form>
          ) : loading ? (
            <p className="text-xs text-[#A1A1AA]">Memuat daftar akun...</p>
          ) : (
            <div className="space-y-2.5">
              {users.map((user) => {
                const isSelf = user.id === currentProfile?.id;
                return (
                  <div
                    key={user.id}
                    className="rounded-lg border border-[#2E2E34] bg-[#202024] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: user.avatar_color }}
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#F4F4F5]">
                              {user.full_name}
                            </span>
                            <span className="text-[11px] text-[#A1A1AA]">
                              @{user.username}
                            </span>
                            <span className="rounded border border-[#2E2E34] bg-[#18181B] px-1.5 py-0.5 text-[10px] uppercase text-[#529970]">
                              {user.role}
                            </span>
                            {!user.is_active && (
                              <span className="rounded border border-[#7F3A3A] bg-[#2A1C1C] px-1.5 py-0.5 text-[10px] text-[#F2B8B5]">
                                Inactive
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#A1A1AA]">{user.division}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          aria-label={`Assign room for ${user.full_name}`}
                          value={user.room_slot ?? ''}
                          onChange={async (e) => {
                            const nextSlot = (e.target.value || null) as RoomSlot | null;
                            try {
                              await adminApi.updateUser(user.id, { room_slot: nextSlot });
                              await loadUsers();
                              await refreshGallery();
                              setNotice(`Ruangan untuk @${user.username} diperbarui.`);
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : 'Gagal mengubah ruangan.',
                              );
                            }
                          }}
                          className="rounded-md border border-[#2E2E34] bg-[#18181B] px-2 py-1.5 text-[11px] text-[#F4F4F5] outline-none focus:border-[#529970]"
                        >
                          <option value="">No Office</option>
                          <option value="admin_room">Ruang Admin</option>
                          <option value="member_room_1">Member 1</option>
                          <option value="member_room_2">Member 2</option>
                        </select>

                        <label className="flex cursor-pointer items-center gap-1 rounded-md border border-[#2E2E34] bg-[#18181B] px-2.5 py-1.5 text-[11px] text-[#F4F4F5] hover:border-[#529970]">
                          <ImageIcon className="h-3 w-3 text-[#529970]" aria-hidden="true" />
                          <span>Foto Galeri</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => handleAvatarUpload(user.id, e)}
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetId(resetTargetId === user.id ? null : user.id);
                            setResetPasswordValue('');
                          }}
                          className="flex items-center gap-1 rounded-md border border-[#2E2E34] bg-[#18181B] px-2.5 py-1.5 text-[11px] text-[#F4F4F5] hover:border-[#529970]"
                        >
                          <KeyRound className="h-3 w-3 text-[#529970]" aria-hidden="true" />
                          <span>Reset Password</span>
                        </button>

                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleToggleActive(user)}
                            className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium ${
                              user.is_active
                                ? 'border-[#7F3A3A] bg-[#2A1C1C] text-[#F2B8B5]'
                                : 'border-[#3F7D58] bg-[#3F7D58]/20 text-[#529970]'
                            }`}
                          >
                            {user.is_active ? (
                              <>
                                <UserX className="h-3 w-3" aria-hidden="true" />
                                <span>Nonaktifkan</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3 w-3" aria-hidden="true" />
                                <span>Aktifkan</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {(user.room_slot === 'member_room_1' ||
                      user.room_slot === 'member_room_2') && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#2E2E34] bg-[#18181B] px-3 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex items-center gap-1 text-[11px] text-[#A1A1AA]">
                            <KeyRound
                              className="h-3 w-3 text-[#529970]"
                              aria-hidden="true"
                            />
                            <span>Kunci Ruangan:</span>
                          </span>
                          <code className="rounded border border-[#2E2E34] bg-[#202024] px-2 py-0.5 font-mono text-[11px] tracking-wider text-[#F4F4F5]">
                            {user.room_access_key ?? 'Belum Dibuat'}
                          </code>
                          {user.room_access_key && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyKey(user.id, user.room_access_key ?? '')
                              }
                              className="flex items-center gap-1 rounded border border-[#2E2E34] bg-[#202024] px-2 py-0.5 text-[10px] text-[#A1A1AA] hover:border-[#529970] hover:text-[#F4F4F5]"
                            >
                              {copiedUserId === user.id ? (
                                <>
                                  <Check
                                    className="h-3 w-3 text-[#529970]"
                                    aria-hidden="true"
                                  />
                                  <span>Disalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                  <span>Salin</span>
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRegenerateKey(user)}
                            className="flex items-center gap-1 rounded border border-[#2E2E34] bg-[#202024] px-2 py-0.5 text-[10px] text-[#A1A1AA] hover:border-[#529970] hover:text-[#F4F4F5]"
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden="true" />
                            <span>Buat Kunci Baru</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleRoomAccess(user)}
                          className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium ${
                            user.room_access_enabled
                              ? 'border-[#3F7D58] bg-[#3F7D58]/20 text-[#529970]'
                              : 'border-[#7F3A3A] bg-[#2A1C1C] text-[#F2B8B5]'
                          }`}
                        >
                          {user.room_access_enabled ? (
                            <>
                              <LockOpen className="h-3 w-3" aria-hidden="true" />
                              <span>Akses Aktif</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              <span>Izin Dicabut</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {resetTargetId === user.id && (
                      <div className="mt-3 flex items-center gap-2 border-t border-[#2E2E34] pt-3">
                        <input
                          type="password"
                          value={resetPasswordValue}
                          onChange={(e) => setResetPasswordValue(e.target.value)}
                          placeholder="Password baru (min 6 karakter)"
                          className="flex-1 rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-1.5 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                        />
                        <button
                          type="button"
                          onClick={() => handleResetPasswordSubmit(user.id)}
                          className="rounded-lg bg-[#3F7D58] px-3 py-1.5 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970]"
                        >
                          Simpan Password
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
