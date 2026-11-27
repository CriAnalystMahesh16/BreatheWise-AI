/**
 * Shared Tailwind class builders for recurring interactive UI controls.
 */

/**
 * Returns consistent styling for active and inactive buttons inside segmented control groups.
 */
export function getSegmentedButtonClasses(active: boolean, withIcon = false): string {
  const layout = withIcon ? 'inline-flex items-center gap-1.5 ' : '';
  const state = active
    ? 'bg-white text-slate-900 shadow-sm'
    : 'text-slate-600 hover:text-slate-900';
  return `${layout}px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${state}`;
}
