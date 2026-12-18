"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export function rupiahDigits(value: string | number | null | undefined) {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.replace(/^0+(?=\d)/, "");
}

export function formatRupiahInput(value: string | number | null | undefined) {
  return rupiahDigits(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Nilai desimal (titik) dari teks ketikan berformat Indonesia: titik = ribuan, koma = desimal.
 * Koma di akhir dipertahankan ("12.") agar pengguna bisa lanjut mengetik angka desimal.
 */
export function rupiahDecimal(text: string, decimals: number) {
  const [intPart = "", ...rest] = text.replace(/[^\d,]/g, "").split(",");
  const int = rupiahDigits(intPart);
  if (rest.length === 0) return int;
  return `${int || "0"}.${rest.join("").slice(0, decimals)}`;
}

/** Tampilan nilai desimal (titik) sebagai "1.234,5". */
export function formatRupiahDecimal(value: string | number | null | undefined) {
  const [int = "", frac] = String(value ?? "").split(".");
  const head = formatRupiahInput(int);
  return frac === undefined ? head : `${head || "0"},${frac}`;
}

type RupiahInputProps = Omit<React.ComponentProps<"input">, "type" | "value" | "onChange" | "inputMode"> & {
  value: string | number | null | undefined;
  onValueChange: (digits: string) => void;
  inputClassName?: string;
  /** Pengganti awalan "Rp" berbingkai, misalnya ikon diikuti teks "Rp". */
  leading?: React.ReactNode;
  /** Jumlah angka desimal yang boleh diketik (pakai koma). Bawaan 0: hanya bilangan bulat. Nilai dikirim dengan titik desimal. */
  decimals?: number;
};

export const RupiahInput = React.forwardRef<HTMLInputElement, RupiahInputProps>(
  ({ value, onValueChange, className, inputClassName, leading, decimals = 0, ...props }, ref) => {
    const inputRef = React.useRef<HTMLInputElement | null>(null);
    const display = decimals > 0 ? formatRupiahDecimal(value) : formatRupiahInput(value);
    // Karakter bermakna (angka, dan koma bila desimal) dipakai untuk mengembalikan posisi kursor.
    const meaningful = decimals > 0 ? /[\d,]/ : /\d/;

    return (
      <div className={cn("flex h-9 w-full items-center overflow-hidden rounded-md border border-input bg-background text-sm shadow-sm focus-within:ring-1 focus-within:ring-ring", className)}>
        {leading ? (
          <span aria-hidden="true" className="flex h-full shrink-0 items-center gap-2 pl-3">{leading}</span>
        ) : (
          <span aria-hidden="true" className="flex h-full shrink-0 items-center border-r border-input px-3 text-muted-foreground">Rp</span>
        )}
        <input
          {...props}
          ref={(node) => {
            inputRef.current = node;
            if (typeof ref === "function") ref(node);
            else if (ref) ref.current = node;
          }}
          type="text"
          inputMode={decimals > 0 ? "decimal" : "numeric"}
          autoComplete="off"
          value={display}
          onChange={(event) => {
            const caret = event.currentTarget.selectionStart ?? 0;
            let text = event.currentTarget.value;
            // Titik yang baru diketik (mis. tombol desimal numpad) dianggap koma desimal, bukan pemisah ribuan.
            if (decimals > 0 && (event.nativeEvent as InputEvent).data === "." && text[caret - 1] === ".") {
              text = `${text.slice(0, caret - 1)},${text.slice(caret)}`;
            }
            const before = text.slice(0, caret);
            const digitsBeforeCaret = [...before].filter((char) => meaningful.test(char)).length;
            const next = decimals > 0 ? rupiahDecimal(text, decimals) : rupiahDigits(text);
            onValueChange(next);
            requestAnimationFrame(() => {
              const element = inputRef.current;
              if (!element) return;
              let position = 0;
              let seen = 0;
              while (position < element.value.length && seen < digitsBeforeCaret) {
                if (meaningful.test(element.value[position])) seen++;
                position++;
              }
              element.setSelectionRange(position, position);
            });
          }}
          className={cn("h-full min-w-0 flex-1 bg-transparent outline-none", leading ? "pr-3 pl-1" : "px-3", "placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50", inputClassName)}
        />
      </div>
    );
  },
);
RupiahInput.displayName = "RupiahInput";
