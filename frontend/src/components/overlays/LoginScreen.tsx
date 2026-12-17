import { useState } from 'react';
import { ArrowRight, Building2, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { ApiError, authApi } from '../../services/api.ts';
import { useOfficeStore } from '../../store/useOfficeStore.ts';

export function LoginScreen() {
  const authNotice = useOfficeStore((state) => state.authNotice);
  const setSession = useOfficeStore((state) => state.setSession);
  const clearAuthNotice = useOfficeStore((state) => state.clearAuthNotice);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanedUser = username.trim().toLowerCase();
    if (cleanedUser.length < 3) {
      setError('Username minimal 3 karakter.');
      return;
    }
    if (password.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }

    setSubmitting(true);
    setError(null);
    clearAuthNotice();
    try {
      const session = await authApi.login(cleanedUser, password);
      setSession(session);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Tidak dapat terhubung ke server autentikasi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = error ?? authNotice;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#141417]/80 p-4 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#2E2E34] bg-[#18181B] p-6 shadow-2xl">
        <div className="mb-5 flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#2E2E34] bg-[#202024] text-[#529970]">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="login-title"
              className="text-base font-semibold tracking-tight text-[#F4F4F5]"
            >
              Spatial Workspace Sign In
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
              Masuk menggunakan username dan password yang diberikan administrator tim.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-username"
              className="mb-1.5 block text-xs font-medium text-[#F4F4F5]"
            >
              Username
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              autoFocus
              maxLength={24}
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. arie.pratama"
              className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3.5 py-2.5 text-sm text-[#F4F4F5] placeholder-[#71717A] outline-none transition-colors focus:border-[#529970]"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-xs font-medium text-[#F4F4F5]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError(null);
                }}
                placeholder="Masukkan password akun"
                className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] py-2.5 pl-3.5 pr-10 text-sm text-[#F4F4F5] placeholder-[#71717A] outline-none transition-colors focus:border-[#529970]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#A1A1AA] hover:text-[#F4F4F5]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {displayError && (
            <div
              role="alert"
              className="rounded-lg border border-[#7F3A3A] bg-[#2A1C1C] px-3 py-2 text-xs text-[#F2B8B5]"
            >
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#3F7D58] px-4 py-2.5 text-sm font-medium text-[#F4F4F5] transition-colors hover:bg-[#529970] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Memverifikasi...' : 'Sign In'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-5 flex items-center gap-2 border-t border-[#2E2E34] pt-4 text-[11px] text-[#A1A1AA]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#529970]" aria-hidden="true" />
          <span>Akses tertutup. Pembuatan akun baru hanya tersedia melalui Admin.</span>
        </div>
      </div>
    </div>
  );
}
