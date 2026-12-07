/**
 * Sylhet Ride mark: a three-wheeled CNG seen from the side, on a road line,
 * inside a rounded deep-green tile. Original artwork.
 */
export function LogoMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} role="img" aria-label="Sylhet Ride">
      <rect width="48" height="48" rx="13" fill="#065f3d" />
      <rect x="1.5" y="1.5" width="45" height="45" rx="11.5" fill="none" stroke="#10b981" strokeOpacity="0.45" />
      {/* canopy and body */}
      <path d="M12.5 29V19.5c0-2.4 1.5-4.6 3.8-5.4l1.5-.5h13.4c2.4 0 4.3 1.9 4.3 4.3V29z" fill="#fff" />
      {/* windscreen and rear window */}
      <path d="M15.4 22.6v-2.7c0-1.3.8-2.5 2-2.9l.6-.2h4.6v5.8z" fill="#065f3d" />
      <rect x="25.2" y="16.8" width="7.4" height="5.8" rx="1.2" fill="#065f3d" />
      {/* green body stripe, as on Bangladeshi CNGs */}
      <rect x="12.5" y="24.6" width="23.4" height="2.2" fill="#10b981" />
      {/* wheels */}
      <circle cx="16.4" cy="30.6" r="3.9" fill="#052e1c" stroke="#fff" strokeWidth="1.8" />
      <circle cx="31.6" cy="30.6" r="3.9" fill="#052e1c" stroke="#fff" strokeWidth="1.8" />
      {/* road */}
      <path d="M8 37.5h6m4 0h12m4 0h6" stroke="#c7e66b" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ light = false, label = "Sylhet Ride" }: { light?: boolean; label?: string }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={38} />
      <span className={`text-[1.15rem] font-extrabold tracking-tight ${light ? "text-white" : "text-brand-950"}`}>
        {label.split(" ")[0]}
        <span className={light ? "text-emerald-accent" : "text-brand-700"}> {label.split(" ").slice(1).join(" ")}</span>
      </span>
    </span>
  );
}
