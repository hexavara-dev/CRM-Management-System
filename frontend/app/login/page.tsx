"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Eye, EyeOff, Handshake, LayoutGrid, Loader2, Lock, LogIn, Mail, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ErrorText } from "@/components/ui/error-text";
import { cn } from "@/lib/utils";
import { type LoginFormData, loginSchema } from "@/schemas/auth.schema";

const FEATURES = [
  { icon: LayoutGrid, text: "Project, unit, dan harga dalam satu tempat" },
  { icon: Users, text: "Pipeline lead dan jadwal kunjungan" },
  { icon: Handshake, text: "Reservasi dan deal yang selalu sinkron" },
];

function Field({ label, htmlFor, error, children }: { label: string; htmlFor: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-[#1f1f1f]">
        {label}
      </label>
      {children}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

const inputClass =
  "h-11 w-full rounded-lg border border-input bg-white pl-10 text-sm shadow-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-[#1980C0] focus-visible:ring-3 focus-visible:ring-[#1980C0]/20 aria-invalid:border-destructive";

export default function LoginPage() {
  const { login, isLoading } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  return (
    <div className="grid min-h-svh bg-[#F6FAFD] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#1980C0] to-[#0F5C8C] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden="true" className="absolute -top-24 -right-24 size-80 rounded-full bg-white/10" />
        <div aria-hidden="true" className="absolute -bottom-32 -left-20 size-96 rounded-full bg-white/5" />
        <div className="relative flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-white/15">
            <Building2 className="size-6" />
          </span>
          <div className="leading-tight">
            <p className="text-lg font-bold">Hexavara</p>
            <p className="text-sm text-white/75">CRM</p>
          </div>
        </div>
        <div className="relative max-w-md space-y-6">
          <h2 className="text-3xl font-bold leading-tight">Kelola penjualan properti dari lead sampai deal.</h2>
          <ul className="space-y-3">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-white/90">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/60">© {new Date().getFullYear()} Hexavara</p>
      </aside>

      <main className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-8 rounded-2xl border border-[#E4E4E7] bg-white p-6 shadow-[0_8px_24px_rgba(16,24,40,0.06)] sm:p-8">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#1980C0] text-white">
              <Building2 className="size-5" />
            </span>
            <p className="text-lg font-bold text-[#1f1f1f]">Hexavara CRM</p>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-[#1f1f1f]">Masuk ke akun Anda</h1>
            <p className="text-sm text-[#475467]">Gunakan email dan password yang diberikan admin.</p>
          </div>

          <form onSubmit={form.handleSubmit((data) => login(data))} className="space-y-5" noValidate>
            <Field label="Email" htmlFor="email" error={errors.email?.message}>
              <div className="relative">
                <Mail aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6b6b6b]" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@perusahaan.com"
                  aria-invalid={!!errors.email}
                  className={cn(inputClass, "pr-3")}
                  {...form.register("email")}
                />
              </div>
            </Field>

            <Field label="Password" htmlFor="password" error={errors.password?.message}>
              <div className="relative">
                <Lock aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6b6b6b]" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Masukkan password"
                  aria-invalid={!!errors.password}
                  className={cn(inputClass, "pr-11")}
                  {...form.register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#6b6b6b] hover:bg-[#F3F3F3]"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>

            <Button type="submit" disabled={isLoading} className="h-11 w-full bg-[#1980C0] text-base text-white hover:bg-[#166ea6]">
              {isLoading ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
              {isLoading ? "Memproses..." : "Masuk"}
            </Button>
          </form>

          <p className="text-center text-xs text-[#6b6b6b]">Belum punya akun? Hubungi admin perusahaan Anda.</p>
        </div>
      </main>
    </div>
  );
}
