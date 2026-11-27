import type { SVGProps } from "react";

/**
 * Small inline SVG icons (no icon library needed).
 * Each icon is a component that accepts normal <svg> props, e.g. className.
 * `currentColor` makes the icon use the surrounding text color.
 */
type IconProps = SVGProps<SVGSVGElement>;

function BaseIcon({ children, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      width={20}
      height={20}
      {...props}
    >
      {children}
    </svg>
  );
}

export const PlusIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M12 5v14M5 12h14" />
  </BaseIcon>
);
export const SearchIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </BaseIcon>
);
export const PencilIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
    <path d="m13.5 6.5 4 4" />
  </BaseIcon>
);
export const TrashIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
  </BaseIcon>
);
export const CheckIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="m5 12 5 5L20 7" />
  </BaseIcon>
);
export const SunIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </BaseIcon>
);
export const MoonIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />
  </BaseIcon>
);
export const MonitorIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  </BaseIcon>
);
export const MenuIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </BaseIcon>
);
export const XIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M18 6 6 18M6 6l12 12" />
  </BaseIcon>
);
export const DashboardIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <rect x="3" y="3" width="7" height="9" rx="1.5" />
    <rect x="14" y="3" width="7" height="5" rx="1.5" />
    <rect x="14" y="12" width="7" height="9" rx="1.5" />
    <rect x="3" y="16" width="7" height="5" rx="1.5" />
  </BaseIcon>
);
export const SparklesIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
  </BaseIcon>
);
export const ListIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="M4 6h.01M4 12h.01M4 18h.01" />
  </BaseIcon>
);
export const CircleCheckIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.5 12 2.5 2.5 4.5-5" />
  </BaseIcon>
);
export const ClockIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </BaseIcon>
);
export const FlagIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </BaseIcon>
);
export const AlertIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v4M12 16h.01" />
  </BaseIcon>
);
export const RefreshIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" />
  </BaseIcon>
);

export const SendIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M5 12h13M12 5l7 7-7 7" />
  </BaseIcon>
);
export const ChatIcon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12Z" />
  </BaseIcon>
);

/** Animated loading spinner. */
export function Spinner({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
