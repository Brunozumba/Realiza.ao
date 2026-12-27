interface BrandMarkProps {
  className?: string;
}

/**
 * Geometric ticket-monogram icon for realiza.ao (mechanical orange + baby blue + obsidian).
 */
export function BrandMark({ className = 'w-6 h-6' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="9" fill="#0A0A0C" />
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        stroke="#89CFF0"
        strokeOpacity="0.4"
        strokeWidth="1.2"
      />
      {/* Stylized notched ticket + R spark */}
      <path
        d="M9 10.5C9 9.67157 9.67157 9 10.5 9H17.5C20.5376 9 23 11.4624 23 14.5C23 16.588 21.8364 18.4046 20.1225 19.3358L23 23H18.8L16.3 19.8H13V23H9V10.5ZM13 12.6V16.4H17.2C18.3046 16.4 19.2 15.5046 19.2 14.5C19.2 13.4954 18.3046 12.6 17.2 12.6H13Z"
        fill="#FF5A00"
      />
      <circle cx="23.5" cy="9.5" r="2.5" fill="#89CFF0" />
    </svg>
  );
}
