import { QueryParamValue } from '@core/api/query-params.util';
import { sortQueryParams } from '@shared/utils/list-query';
import { PRODUCT_SORTABLE_COLUMNS, ProductListQuery } from '../models/product-filters.model';

/** `BaseController::handleIndex` reads `per_page` and defaults to 10. */
export const PRODUCT_PAGE_SIZE = 10;

export function productListParams(query: ProductListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? PRODUCT_PAGE_SIZE,
    search: query.search,
    status: query.status,
    type: query.type,
    brandId: query.brandId,
    categoryId: query.categoryId,
    ...sortQueryParams(query.sort, PRODUCT_SORTABLE_COLUMNS),
  };
}
