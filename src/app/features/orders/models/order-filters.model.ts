import { OrderStatus, OrderStatusValues } from '@domain/enums/order-status';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/** Search matches the order number or buyer name in the selected workspace. */
export interface OrderFilters {
  status: OrderStatus;
  /** Parent scope supplied by the related list. The server checks ownership. */
  productId: number;
  dateRange: readonly [string, string];
}

export const ORDER_FILTER_SPEC: FilterSpec<OrderFilters> = {
  status: enumQueryValue(OrderStatusValues),
  productId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type OrderPageQuery = ListQuery<OrderFilters>;
