"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  CarFront,
  ChartNoAxesColumnIncreasing,
  Eye,
  EyeOff,
  Factory,
  GraduationCap,
  HeartPulse,
  House,
  KeyRound,
  LayoutGrid,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Plane,
  ShoppingBag,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ErrorText } from "@/components/ui/error-text";
import { cn } from "@/lib/utils";
import { type LoginFormData, loginSchema } from "@/schemas/auth.schema";

const SLIDES = [
  {
    title: "Platform CRM untuk Berbagai Kebutuhan Bisnis",
    text: "Kelola hubungan pelanggan, pipeline penjualan, dan operasional produk dalam satu platform yang terintegrasi.",
    items: [
      [Users, "Kelola Pelanggan & Leads"],
      [LayoutGrid, "Pipeline & Deals"],
      [ShoppingBag, "Manajemen Produk Penjualan"],
    ],
  },
  {
    title: "Cocok untuk Berbagai Jenis Bisnis",
    text: "CRM yang fleksibel dan dapat disesuaikan dengan proses penjualan di berbagai industri.",
    items: [
      [House, "Property & Real Estate"],
      [Factory, "Manufaktur"],
      [KeyRound, "Persewaan (Rental)"],
      [CarFront, "Otomotif"],
      [Plane, "Agent Travel"],
      [HeartPulse, "Layanan Kesehatan"],
      [ShoppingBag, "Ritel & Distribusi"],
      [GraduationCap, "Pendidikan\n& Pelatihan"],
    ],
  },
  {
    title: "Tingkatkan Penjualan dan Kelola Pelanggan dalam Satu Platform",
    text: "Dari leads hingga closing, bangun hubungan pelanggan lebih kuat dan dorong pertumbuhan bisnis Anda.",
    items: [
      [ChartNoAxesColumnIncreasing, "Konversi Leads lebih Tinggi"],
      [Users, "Hubungan Pelanggan Lebih Baik"],
      [LayoutGrid, "Kinerja Tim Lebih Terukur"],
    ],
  },
] as const;

const ITEM_ANIMATION_DELAYS = [
  "delay-200",
  "delay-300",
  "delay-300",
  "delay-500",
  "delay-500",
  "delay-700",
  "delay-700",
  "delay-1000",
] as const;

function Field({
  label,
  htmlFor,
  error,
  children,
}: { label: string; htmlFor: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="text-[13px] font-semibold text-[#1f1f1f]"
      >
        {label}
      </label>
      {children}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

const inputClass =
  "h-10 w-full rounded-lg border border-[#D7E1EC] bg-white pl-10 text-sm shadow-xs outline-none transition-colors placeholder:text-[#667085] focus-visible:border-[#1980C0] focus-visible:ring-3 focus-visible:ring-[#1980C0]/20 aria-invalid:border-destructive";
const helperTextClass = "text-[10px] leading-[1.4]";

export default function LoginPage() {
  const { login, isLoading } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(
      () => setSlide((value) => (value + 1) % SLIDES.length),
      5500,
    );
    return () => window.clearInterval(timer);
  }, []);
  const current = SLIDES[slide];
  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
    mode: "onTouched",
  });
  const { errors } = form.formState;

  return (
    <div className="relative min-h-svh overflow-hidden bg-[#f8fcff]">
      <aside className="relative z-10 hidden min-h-svh w-[59vw] text-white lg:block">
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 size-full"
        >
          <defs>
            <linearGradient
              id="login-panel-gradient"
              x1="0"
              y1="0"
              x2="0.95"
              y2="1"
            >
              <stop offset="0" stopColor="#0794e7" />
              <stop offset="0.58" stopColor="#087dca" />
              <stop offset="1" stopColor="#14b8ed" />
            </linearGradient>
            <clipPath id="login-panel-clip">
              <path d="M0 0H920C870 205 855 405 868 575C882 752 930 900 1000 1000H0Z" />
            </clipPath>
          </defs>
          <g clipPath="url(#login-panel-clip)">
            <rect
              width="1000"
              height="1000"
              fill="url(#login-panel-gradient)"
            />
            <path
              d="M0 830C245 745 510 724 1000 790V1000H0Z"
              fill="#50c9f5"
              fillOpacity="0.42"
            />
          </g>
        </svg>
        <Image
          src="/images/login-image.png"
          alt=""
          width={600}
          height={419}
          priority
          aria-hidden="true"
          className="pointer-events-none absolute right-[7%] bottom-[4%] z-20 w-[38%] max-w-[330px] object-contain"
        />
        <div
          key={slide}
          className={cn(
            "absolute top-[22vh] left-[5vw] z-20 text-left",
            slide === 1 ? "w-[430px] max-w-[calc(100%-10vw)]" : "w-[360px]",
          )}
        >
          <h2
            className={cn(
              "animate-in fade-in slide-in-from-bottom-3 fill-mode-both font-extrabold tracking-[-.04em] duration-500 motion-reduce:animate-none",
              "max-w-[360px] text-[30px] leading-[1.08]",
            )}
          >
            {current.title}
          </h2>
          <p
            className={cn(
              "animate-in fade-in slide-in-from-bottom-2 mt-3 max-w-[360px] fill-mode-both text-[16px] leading-[1.35] duration-500 delay-100 motion-reduce:animate-none",
            )}
          >
            {current.text}
          </p>
          <ul
            className={cn(
              "mt-5",
              slide === 1
                ? "grid auto-rows-8 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-5 gap-y-2.5"
                : "space-y-2.5",
            )}
          >
            {current.items.map(([Icon, text], index) => (
              <li
                key={text}
                className={cn(
                  "animate-in fade-in slide-in-from-bottom-2 flex min-w-0 items-center fill-mode-both font-bold duration-500 motion-reduce:animate-none",
                  ITEM_ANIMATION_DELAYS[index],
                  slide === 1
                    ? "h-8 gap-2 text-[14px] leading-[1.15]"
                    : "gap-2.5 text-[14px]",
                )}
              >
                <span
                  className={cn(
                    "flex shrink-0 items-center justify-center bg-white/20",
                    slide === 1 ? "size-8 rounded-xl" : "size-8 rounded-lg",
                  )}
                >
                  <Icon
                    className={slide === 1 ? "size-[18px]" : "size-[17px]"}
                  />
                </span>
                <span
                  className={cn(
                    slide === 1 && "max-w-[92px] whitespace-pre-line",
                  )}
                >
                  {text}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="absolute bottom-[12.5%] left-[5vw] z-30 flex gap-1.5">
          {SLIDES.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Slide ${index + 1}`}
              aria-current={index === slide ? "true" : undefined}
              onClick={() => setSlide(index)}
              className={cn(
                "size-2 cursor-pointer rounded-full transition-colors",
                index === slide ? "bg-white" : "bg-white/45 hover:bg-white/70",
              )}
            />
          ))}
        </div>
        <div
          className={cn(
            "absolute bottom-[8.8%] left-[5vw] z-30 text-white/75",
            helperTextClass,
          )}
        >
          &copy; {new Date().getFullYear()}. All rights reserved.
        </div>
      </aside>

      <main className="relative flex min-h-svh w-full min-w-0 items-center justify-center overflow-hidden px-4 py-8 lg:absolute lg:inset-y-0 lg:right-0 lg:w-[46vw] lg:px-[3vw] lg:py-0">
        <div
          aria-hidden="true"
          className="absolute -right-32 -top-32 size-80 rounded-full bg-[#dceefe]"
        />
        <div className="relative w-full min-w-0 max-w-[400px] space-y-4 rounded-[22px] bg-white p-7 shadow-[0_14px_34px_rgba(33,122,187,.16)]">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#1980C0] text-white">
              <Building2 className="size-5" />
            </span>
            <p className="text-lg font-bold text-[#1f1f1f]">Hexavara CRM</p>
          </div>

          <div className="space-y-1">
            <h1 className="text-[18px] font-extrabold text-[#06185b]">
              Masuk ke Akun Anda
            </h1>
            <p className={cn("text-[#475467]", helperTextClass)}>
              Gunakan email dan password yang terdaftar di CRM.
            </p>
          </div>

          <form
            onSubmit={form.handleSubmit((data) => login(data))}
            className="space-y-4"
            noValidate
          >
            <Field label="Email" htmlFor="email" error={errors.email?.message}>
              <div className="relative">
                <Mail
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6b6b6b]"
                />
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
            <Field
              label="Password"
              htmlFor="password"
              error={errors.password?.message}
            >
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6b6b6b]"
                />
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
                  aria-label={
                    showPassword ? "Sembunyikan password" : "Tampilkan password"
                  }
                  className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#6b6b6b] hover:bg-[#F3F3F3]"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
            </Field>

            <div
              className={cn(
                "flex items-center justify-between text-[#667085]",
                helperTextClass,
              )}
            >
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  defaultChecked
                  className="size-4 accent-[#008bec]"
                />{" "}
                Ingat saya
              </label>
              <a href="#" className="font-semibold text-[#008bec]">
                Lupa password?
              </a>
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="h-10 w-full rounded-lg bg-[linear-gradient(180deg,#0797ED_0%,#0878D1_100%)] text-sm font-semibold text-white shadow-sm hover:brightness-95"
            >
              {isLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LogIn className="size-4" />
              )}
              {isLoading ? "Memproses..." : "Masuk"}
            </Button>
          </form>

          <div className="space-y-4 text-center">
            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-[#DCE7F0]" />
              <p className={cn("shrink-0 text-[#667085]", helperTextClass)}>
                Belum punya akun?
              </p>
              <span className="h-px flex-1 bg-[#DCE7F0]" />
            </div>
            <Button
              asChild
              variant="outline"
              className="h-10 w-full rounded-lg border-[#9CCAF1] text-xs font-semibold text-[#06185b] hover:bg-[#F3F9FE] hover:text-[#06185b]"
            >
              <Link href="/register">
                <Building2 className="size-4" />
                Daftar Perusahaan
              </Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
