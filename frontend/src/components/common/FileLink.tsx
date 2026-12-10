import React from 'react';
import { absoluteFileUrl } from '@/api/files.api';
import { openPrivateFile } from '@/hooks/useAuthedFileUrl';
import { isOwnFileUrl } from '@/lib/files.logic';
import toast from 'react-hot-toast';
import { translate } from '@/i18n';

/**
 * Drop-in `<a>` for stored file URLs. Our own `/api/v1/files/:id/open` links
 * need the auth header, which a plain anchor cannot send, so they are fetched
 * with it and opened as a blob. Everything else is a normal link.
 */
export default function FileLink({ href, onClick, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const own = isOwnFileUrl(href);
  return (
    <a
      {...rest}
      href={own ? absoluteFileUrl(href) : href}
      onClick={(e) => {
        onClick?.(e);
        if (own && !e.defaultPrevented && href && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          openPrivateFile(href).catch(() => toast.error(translate('Could not open this file.')));
        }
      }}
    >
      {children}
    </a>
  );
}
