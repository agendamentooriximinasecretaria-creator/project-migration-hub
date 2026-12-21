import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/cad/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  tone?: string;
  indicatorClassName?: string;
}

export function Select({
  value,
  onValueChange,
  options,
  placeholder = 'Selecione…',
  className,
  disabled,
  id,
  'aria-label': ariaLabel,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string | undefined;
  className?: string | undefined;
  disabled?: boolean | undefined;
  id?: string | undefined;
  'aria-label'?: string;
}) {
  const selectedOption = options.find((option) => option.value === value);

  return (
    <SelectPrimitive.Root {...(value ? {value} : {})} onValueChange={onValueChange} disabled={disabled ?? false}>
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[placeholder]:text-muted-foreground',
          selectedOption?.tone && 'ring-1 ring-inset',
          selectedOption?.tone,
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="h-4 w-4 opacity-60" aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-72 min-w-[8rem] overflow-hidden rounded-xl border border-border bg-card text-foreground shadow-pop"
        >
          <SelectPrimitive.Viewport className="p-1">
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className={cn(
                  'relative flex w-full cursor-pointer select-none items-center rounded-lg py-2 pl-8 pr-3 text-sm outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
                  opt.tone
                    ? 'mb-1 ring-1 ring-inset focus:brightness-95 dark:focus:brightness-110'
                    : 'focus:bg-brand-50 focus:text-brand-700 dark:focus:bg-slate-800',
                  opt.tone,
                )}
              >
                <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                  <SelectPrimitive.ItemIndicator>
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </SelectPrimitive.ItemIndicator>
                </span>
                <SelectPrimitive.ItemText>
                  {opt.indicatorClassName ? (
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden="true" className={cn('h-2 w-2 shrink-0 rounded-full', opt.indicatorClassName)} />
                      <span>{opt.label}</span>
                    </span>
                  ) : opt.label}
                </SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
