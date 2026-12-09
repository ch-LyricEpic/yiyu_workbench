interface BrandMarkProps {
  size?: number
}

export function BrandMark({ size = 27 }: BrandMarkProps) {
  return (
    <span
      className="brand-mark"
      style={{ width: size, height: size, borderRadius: Math.max(7, Math.round(size * 0.3)) }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.56)}
        height={Math.round(size * 0.56)}
        viewBox="0 0 16 16"
        fill="none"
      >
        <path
          d="M3 3.2 8 8.4l5-5.2M8 8.4v4.6"
          stroke="currentColor"
          strokeWidth="1.55"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8" cy="13" r="0.9" fill="currentColor" opacity="0.45" />
      </svg>
    </span>
  )
}
