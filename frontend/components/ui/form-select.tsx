import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  Controller,
  RegisterOptions,
  get,
  useFormContext,
} from "react-hook-form";
import { LabelText } from "./label-text";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { useRef, useState } from "react";
import { ErrorText } from "./error-text";

export type SelectOptions = {
  label: string;
  value: string;
  color?: string | null;
};

type InputSelectProps = {
  options: SelectOptions[];
  name: string;
  isLoading?: boolean;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  labelClassname?: string;
  validation?: RegisterOptions;
  searchable?: boolean;
  filterOptionsBySearch?: boolean;
  /** Tidak lagi diperlukan: daftar otomatis dirender di dalam modal terdekat. */
  portalInsideDialog?: boolean;
  /** Kelas tinggi daftar pilihan (searchable); bawaan max-h-56. */
  listClassName?: string;
  searchValue?: string;
  searchPlaceholder?: string;
  onSearchChange?: (value: string) => void;
  onValueChange?: (value: string) => void;
  renderOption?: (option: SelectOptions, selected: boolean) => ReactNode;
  /** Posisi daftar (non-searchable): "popper" tampil di bawah trigger, bawaan menimpa trigger. */
  position?: "item-aligned" | "popper";
} & React.HTMLAttributes<HTMLSelectElement>;

export default function FormSelect({
  label,
  name,
  labelClassname,
  className,
  disabled,
  required = false,
  isLoading,
  placeholder,
  validation,
  options,
  searchable = false,
  filterOptionsBySearch = false,
  listClassName,
  searchValue,
  searchPlaceholder = "Search...",
  onSearchChange,
  onValueChange,
  renderOption,
  position,
}: InputSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [internalSearch, setInternalSearch] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Dibaca saat render setelah popover dibuka (trigger sudah terpasang).
  const dialogContainer = triggerRef.current?.closest<HTMLElement>("[data-slot='dialog-content']") ?? undefined;
  const currentSearch = searchValue ?? internalSearch;
  const {
    control,
    formState: { errors },
  } = useFormContext();

  const error = get(errors, name);

  return (
    <Controller
      control={control}
      name={name}
      rules={validation}
      render={({ field }) => {
        const selectedOption = options.find(
          (option) => option.value === field.value,
        );
        const visibleOptions = filterOptionsBySearch
          ? options.filter((option) =>
              option.label
                .toLowerCase()
                .includes(currentSearch.trim().toLowerCase()),
            )
          : options;

        return (
          <div>
            {label && (
              <LabelText className={labelClassname}>
                {label}
                {required && <span className="ml-1 text-destructive">*</span>}
              </LabelText>
            )}
            {searchable ? (
              <Popover
                open={isOpen}
                onOpenChange={(nextOpen) => {
                  setIsOpen(nextOpen);
                  if (!nextOpen && filterOptionsBySearch) setInternalSearch("");
                }}
              >
                <PopoverTrigger asChild>
                  <button
                    ref={triggerRef}
                    type="button"
                    disabled={disabled || isLoading}
                    className={cn(
                      "flex h-8 w-full items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent py-1 pr-2 pl-2.5 text-left text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
                      !selectedOption && "text-muted-foreground",
                      error && "border-destructive",
                      className,
                    )}
                    aria-invalid={!!error}
                  >
                    <span className="truncate">
                      {selectedOption && renderOption
                        ? renderOption(selectedOption, true)
                        : selectedOption?.label ||
                        placeholder ||
                        "Select an option"}
                    </span>
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  // Selalu dirender di dalam modal bila ada, agar daftar tidak tertutup dan tetap bisa di-scroll.
                  portalContainer={dialogContainer}
                  // Modal memotong isi yang keluar batasnya: posisikan (balik ke atas bila perlu) di dalam modal.
                  collisionBoundary={dialogContainer}
                  collisionPadding={8}
                  className="z-[999] w-[var(--radix-popover-trigger-width)] p-2"
                >
                  <Input
                    autoFocus
                    value={currentSearch}
                    placeholder={searchPlaceholder}
                    onChange={(event) => {
                      if (onSearchChange) onSearchChange(event.target.value);
                      else setInternalSearch(event.target.value);
                    }}
                  />
                  <div className={cn("scrollbar-styled mt-2 max-h-[min(14rem,calc(var(--radix-popover-content-available-height)-4rem))] overflow-y-auto overscroll-contain", listClassName)}>
                    {isLoading ? (
                      <div className="px-2 py-3 text-sm text-muted-foreground">
                        Memuat...
                      </div>
                    ) : visibleOptions.length > 0 ? (
                      visibleOptions.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className="w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent"
                          onClick={() => {
                            field.onChange(option.value);
                            onValueChange?.(option.value);
                            setIsOpen(false);
                            if (filterOptionsBySearch) setInternalSearch("");
                          }}
                        >
                          {renderOption
                            ? renderOption(option, option.value === field.value)
                            : option.label}
                        </button>
                      ))
                    ) : (
                      <div className="px-2 py-3 text-sm text-muted-foreground">
                        Tidak ada pilihan yang cocok
                      </div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            ) : (
              <Select
                disabled={disabled || isLoading}
                onValueChange={(value) => {
                  field.onChange(value);
                  onValueChange?.(value);
                }}
                value={field.value}
              >
                <SelectTrigger
                  className={cn(className, error && "border-destructive")}
                  aria-invalid={!!error}
                >
                  <SelectValue placeholder={placeholder} />
                </SelectTrigger>
                <SelectContent className="z-[999]" position={position} sideOffset={position === "popper" ? 6 : undefined}>
                  {options.length > 0 ? (
                    options.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value}
                        className={renderOption ? "data-[state=checked]:bg-primary-surface data-[state=checked]:text-primary" : undefined}
                      >
                        {renderOption
                          ? renderOption(option, option.value === field.value)
                          : option.label}
                      </SelectItem>
                    ))
                  ) : (
                    <div className="px-2 py-1.5 text-sm text-muted-foreground">
                      No options available
                    </div>
                  )}
                </SelectContent>
              </Select>
            )}
            {error && <ErrorText>{error.message?.toString()}</ErrorText>}
          </div>
        );
      }}
    />
  );
}
