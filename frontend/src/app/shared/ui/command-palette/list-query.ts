import { DestroyRef, inject } from '@angular/core';
import { FormControl } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';

/**
 * Lets the command palette (and links) drive a list page through the URL:
 *   ?buscar=arroz  → fills the page's search box
 *   ?nuevo=1       → opens its "create" dialog
 * The parameters are removed right after, so a reload does not repeat them.
 * Call from the list component's constructor.
 */
export function handleListQuery(options: {
  search?: FormControl<string>;
  create?: (params: ParamMap) => void;
}): void {
  const route = inject(ActivatedRoute);
  const router = inject(Router);
  const sub = route.queryParamMap.subscribe((params) => {
    const q = params.get('buscar');
    const create = params.get('nuevo') === '1';
    if (q == null && !create) return;
    if (q != null) options.search?.setValue(q);
    if (create && options.create) setTimeout(() => options.create!(params));
    void router.navigate([], { relativeTo: route, queryParams: {}, replaceUrl: true });
  });
  inject(DestroyRef).onDestroy(() => sub.unsubscribe());
}
