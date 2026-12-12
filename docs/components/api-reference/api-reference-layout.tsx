import type * as React from 'react';

import { ApiReferencePager } from '@/components/api-reference/pager';
import { Stack } from '@/components/ui/stack';
import type { ApiReferencePath } from '@/lib/api-metadata';

type ApiReferenceLayoutProps = {
  /** API reference page content rendered above the pager. */
  children: React.ReactNode;
  /** Path of the API reference page currently in view. */
  currentHref: ApiReferencePath;
};

/**
 * Provides the shared outer layout and pager for API reference detail pages.
 * @param props Layout content and current API reference path.
 * @returns API reference detail page layout.
 */
export function ApiReferenceLayout({
  children,
  currentHref
}: ApiReferenceLayoutProps) {
  return (
    <Stack variant='main' className='container mx-auto px-4 py-10' gap='xl'>
      {children}
      <ApiReferencePager currentHref={currentHref} />
    </Stack>
  );
}
