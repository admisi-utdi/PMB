import type { SVGProps } from "react";

/**
 * Original decorative accreditation badge, not an accreditor seal.
 * Render only for a verified, current "Unggul" accreditation.
 * Inline SVG inherits the active theme's CSS variables.
 *
 * Map these local presentation roles to the actual existing PMB tokens:
 *   --pmb-badge-bg      (surface / primary background)
 *   --pmb-badge-fg      (contrasting foreground)
 *   --pmb-badge-accent  (contrasting accent)
 *
 * Fallback navy/gold colors are for isolated preview only.
 * Do not copy them into the production theme registry or modify any theme.
 * No client boundary, dependency, theme switcher, or business logic needed.
 */
export type AccreditationBadgeProps = Omit<
  SVGProps<SVGSVGElement>,
  "children" | "width" | "height"
> & { size?: number | string };

export default function AccreditationBadge({
  size,
  style,
  ...props
}: AccreditationBadgeProps) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 180 180"
      role="img"
      aria-label="Akreditasi Unggul"
      style={{
        display: "block",
        ...(size ? { width: size } : {}),
        maxWidth: "100%",
        height: "auto",
        aspectRatio: "1",
        flexShrink: 0,
        ...style,
      }}
    >
      <title>Akreditasi Unggul</title>
      <circle cx="90" cy="90" r="86" fill="var(--pmb-badge-bg, #0D2140)"/>
      <circle cx="90" cy="90" r="85" fill="none" stroke="var(--pmb-badge-accent, #D4AF37)" strokeWidth="3.5"/>
      <circle cx="90" cy="90" r="78.5" fill="none" stroke="var(--pmb-badge-accent, #D4AF37)" strokeWidth="1.2"/>
      <g fill="var(--pmb-badge-accent, #D4AF37)" aria-hidden="true">
        <path d="M66 45 90 34 114 45 90 56Z"/>
        <path d="M75 51v11q15 9 30 0V51L90 58Z"/>
        <path d="M111 46h2v18h-2z"/>
        <path d="M110 62h4l1 6h-6z"/>
        <path d="M45 51h17v1.8H45zM118 51h17v1.8h-17z"/>
      </g>
      <g fill="var(--pmb-badge-fg, #F5DC92)" fontFamily="Arial, system-ui, sans-serif" fontWeight="800" textAnchor="middle">
        <text x="90" y="86" fontSize="15" letterSpacing="1.2">AKREDITASI</text>
        <text x="90" y="117" fontSize="30" letterSpacing="0.3">UNGGUL</text>
      </g>
      <g fill="var(--pmb-badge-accent, #D4AF37)" aria-hidden="true">
        <path d="M90 133l2.7 6.5 7 .5-5.5 4.5 1.8 6.8-6-3.8-6 3.8 1.8-6.8-5.5-4.5 7-.5Z"/>
        <path d="M40 121q3 19 30 31l1-2q-25-12-29-30Z"/>
        <path d="M140 121q-3 19-30 31l-1-2q25-12 29-30Z"/>
        <path d="M45 129q-12-3-10-13 10 3 10 13M51 136q-11-1-14-10 11-1 14 10M60 143q-12 2-17-6 11-3 17 6M68 148q-10 4-17-2 10-6 17 2"/>
        <path d="M135 129q12-3 10-13-10 3-10 13M129 136q12-1 14-10-11-1-14 10M120 143q12 2 17-6-11-3-17 6M112 148q10 4 17-2-10-6-17 2"/>
      </g>
    </svg>
  );
}
