import type { VisualStatusKind } from '../lib/workflowCanvasLayout';

interface WorkflowStatusBadgeProps {
  status: VisualStatusKind;
  label?: string;
  compact?: boolean;
  darkSurface?: boolean;
}

export function WorkflowStatusGlyph({
  status,
  size = 16,
}: {
  status: VisualStatusKind;
  size?: number;
}) {
  if (status === 'completed') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="9" cy="9" r="8" fill="#16A34A" />
        <path
          d="M5.6 9.2L7.9 11.4L12.5 6.8"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (status === 'in_progress') {
    // Half-filled amber-orange circle (exact match to Image 2 "In-progress")
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="9" cy="9" r="7.2" stroke="#D97706" strokeWidth="1.7" />
        <path d="M9 3.6 A5.4 5.4 0 0 1 9 14.4 Z" fill="#D97706" />
      </svg>
    );
  }

  if (status === 'in_review') {
    // 3/4 pie-filled blue circle (exact match to Image 2 "In-review")
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="9" cy="9" r="7.2" stroke="#2563EB" strokeWidth="1.7" />
        <path d="M9 9 L9 3.6 A5.4 5.4 0 1 1 3.6 9 Z" fill="#2563EB" />
      </svg>
    );
  }

  if (status === 'error') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="9" cy="9" r="8" fill="#DC2626" />
        <path
          d="M6.5 6.5L11.5 11.5M11.5 6.5L6.5 11.5"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Draft / Pending / Standby: crisp dashed circle (exact match to Image 2 "Draft")
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="9"
        cy="9"
        r="7.2"
        stroke="#64748B"
        strokeWidth="1.6"
        strokeDasharray="3.2 2.4"
      />
    </svg>
  );
}

export function WorkflowStatusBadge({
  status,
  label,
  compact = false,
  darkSurface = false,
}: WorkflowStatusBadgeProps) {
  const palette = darkSurface
    ? {
        draft: 'bg-slate-800 text-slate-300 border-slate-700',
        in_progress: 'bg-amber-950/70 text-amber-300 border-amber-700/60',
        in_review: 'bg-blue-950/70 text-blue-300 border-blue-700/60',
        completed: 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60',
        error: 'bg-red-950/70 text-red-300 border-red-700/60',
      }
    : {
        draft: 'bg-slate-100 text-slate-700 border-slate-200/80',
        in_progress: 'bg-amber-50 text-amber-700 border-amber-200/70',
        in_review: 'bg-blue-50 text-blue-700 border-blue-200/70',
        completed: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
        error: 'bg-red-50 text-red-700 border-red-200/70',
      };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border font-medium whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${palette[status]}`}
    >
      <WorkflowStatusGlyph status={status} size={compact ? 14 : 15} />
      {label && <span>{label}</span>}
    </span>
  );
}
