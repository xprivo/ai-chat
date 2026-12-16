import { SETUP_CONFIG } from '../../config/setup';

export function BetaChip({ className = '' }: { className?: string }) {
  if (!SETUP_CONFIG.E2EE_BETA) return null;
  return (
    <span className={`inline-flex items-center flex-shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none tracking-wide uppercase bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 ${className}`}>
      BETA
    </span>
  );
}
