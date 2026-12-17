import React from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { useMyPermissions } from '@/hooks/usePermissions';
import { hasRight } from '@/lib/permissions';

/** True for ADMIN/SUPER_ADMIN and for roles granted the `properties` right. */
export function useCanManageProperties(): boolean {
  const role = useAuthStore((s) => s.user?.role);
  const { data } = useMyPermissions();
  if (role === 'ADMIN' || role === 'SUPER_ADMIN') return true;
  return !!data?.governed && (hasRight(data.rights, 'properties', 'view') || hasRight(data.elevated, 'properties', 'view'));
}

/** "Manage properties" link to Settings → Properties for this object; hidden for everyone else. */
export const ManagePropertiesLink: React.FC<{ object: string; className?: string }> = ({ object, className }) => {
  const t = useT();
  if (!useCanManageProperties()) return null;
  return (
    <Link
      to={`/settings/properties?object=${encodeURIComponent(object)}`}
      className={
        className ??
        'inline-flex items-center gap-1.5 text-xs font-medium text-primary-600 dark:text-slate-100 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white rounded'
      }
    >
      <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden />
      {t('Manage properties')}
    </Link>
  );
};

export default ManagePropertiesLink;
