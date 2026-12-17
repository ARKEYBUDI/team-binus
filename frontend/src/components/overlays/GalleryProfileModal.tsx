import { useEffect } from 'react';
import { Shield, User, X } from 'lucide-react';
import { useOfficeStore } from '../../store/useOfficeStore.ts';

export function GalleryProfileModal() {
  const activeModal = useOfficeStore((state) => state.activeModal);
  const selected = useOfficeStore((state) => state.selectedGalleryProfile);
  const setActiveModal = useOfficeStore((state) => state.setActiveModal);

  const isOpen = activeModal === 'gallery_profile' && Boolean(selected);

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

  if (!isOpen || !selected) {
    return null;
  }

  const initials = selected.full_name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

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
      aria-labelledby="gallery-profile-title"
    >
      <div className="w-full max-w-sm rounded-xl border border-[#2E2E34] bg-[#18181B] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
            Team Member Profile
          </span>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label="Tutup profil"
            className="rounded-lg p-1 text-[#A1A1AA] hover:bg-[#202024] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col items-center text-center">
          {selected.avatar_url ? (
            <img
              src={selected.avatar_url}
              alt={selected.full_name}
              className="h-28 w-28 rounded-xl border border-[#2E2E34] object-cover"
            />
          ) : (
            <div
              className="flex h-28 w-28 items-center justify-center rounded-xl border border-[#2E2E34] text-2xl font-semibold text-[#F4F4F5]"
              style={{ backgroundColor: selected.avatar_color || '#3F7D58' }}
            >
              {initials || <User className="h-10 w-10" aria-hidden="true" />}
            </div>
          )}

          <h2
            id="gallery-profile-title"
            className="mt-4 text-base font-semibold text-[#F4F4F5]"
          >
            {selected.full_name}
          </h2>
          <p className="text-xs text-[#A1A1AA]">@{selected.username}</p>

          <div className="mt-3 flex items-center gap-2">
            <span className="rounded-md border border-[#2E2E34] bg-[#202024] px-2.5 py-1 text-xs text-[#F4F4F5]">
              {selected.division}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-[#3F7D58]/50 bg-[#3F7D58]/15 px-2.5 py-1 text-xs font-medium text-[#529970]">
              <Shield className="h-3 w-3" aria-hidden="true" />
              <span>{selected.role === 'admin' ? 'Admin' : 'Member'}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
