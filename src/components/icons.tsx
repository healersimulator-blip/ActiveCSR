interface IconProps {
  className?: string;
}

const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function shape(sides: number) {
  switch (sides) {
    case 4:
      return (
        <>
          <path d="M12 3 L21 19 H3 Z" />
          <path d="M12 3 V19" opacity=".45" />
        </>
      );
    case 6:
      return (
        <>
          <rect x="4.5" y="4.5" width="15" height="15" rx="1.5" />
          <path d="M4.5 4.5 L19.5 19.5" opacity=".35" />
        </>
      );
    case 8:
      return (
        <>
          <path d="M12 2 L20 12 L12 22 L4 12 Z" />
          <path d="M12 2 V22 M4 12 H20" opacity=".4" />
        </>
      );
    case 10:
      return (
        <>
          <path d="M12 2 L19.5 9.5 L12 22 L4.5 9.5 Z" />
          <path d="M4.5 9.5 H19.5 M12 2 V22" opacity=".4" />
        </>
      );
    case 12:
      return (
        <>
          <path d="M12 2.5 L21 9.3 L17.6 20 H6.4 L3 9.3 Z" />
          <path d="M12 7 L17 10.6 L15.1 16.4 H8.9 L7 10.6 Z" opacity=".5" />
        </>
      );
    case 100:
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="4.5" opacity=".5" />
        </>
      );
    default:
      return (
        <>
          <path d="M12 2 L20.7 7 V17 L12 22 L3.3 17 V7 Z" />
          <path d="M12 6.2 L17.3 15.4 H6.7 Z" opacity=".5" />
        </>
      );
  }
}

export function DieIcon({ sides, className = "w-5 h-5" }: IconProps & { sides: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} aria-hidden>
      {shape(sides)}
    </svg>
  );
}

export function SwordsIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} aria-hidden>
      <path d="M5 5 L16 16" />
      <path d="M19 5 L8 16" />
      <path d="M14 18 L18 14" />
      <path d="M6 14 L10 18" />
      <path d="M16.5 16.5 L19.5 19.5" />
      <path d="M7.5 16.5 L4.5 19.5" />
    </svg>
  );
}

export function ArrowRightIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} aria-hidden>
      <path d="M4 12 H20" />
      <path d="M14 6 L20 12 L14 18" />
    </svg>
  );
}

export function ArrowLeftIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} aria-hidden>
      <path d="M20 12 H4" />
      <path d="M10 6 L4 12 L10 18" />
    </svg>
  );
}

export function TrashIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} aria-hidden>
      <path d="M4.5 7 H19.5" />
      <path d="M9.5 7 V4.5 H14.5 V7" />
      <path d="M6.5 7 L7.5 19.5 H16.5 L17.5 7" />
      <path d="M10 11 V16 M14 11 V16" />
    </svg>
  );
}

export function ShieldIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} aria-hidden>
      <path d="M12 3 L19.5 6 V11.5 C19.5 16.4 16.4 19.8 12 21.5 C7.6 19.8 4.5 16.4 4.5 11.5 V6 Z" />
    </svg>
  );
}

export function SkullIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} aria-hidden>
      <path d="M12 3.5 C7.3 3.5 4 6.9 4 11 C4 13.4 5.2 15.2 7 16.3 V19.5 H17 V16.3 C18.8 15.2 20 13.4 20 11 C20 6.9 16.7 3.5 12 3.5 Z" />
      <circle cx="9" cy="11" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="15" cy="11" r="1.6" fill="currentColor" stroke="none" />
      <path d="M10.5 19.5 V17 M13.5 19.5 V17" />
    </svg>
  );
}

export function ResetIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} aria-hidden>
      <path d="M4 5 V10 H9" />
      <path d="M4.6 10 A8 8 0 1 1 6.2 16.6" />
    </svg>
  );
}

export function PlusIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} aria-hidden>
      <path d="M12 5 V19 M5 12 H19" />
    </svg>
  );
}
