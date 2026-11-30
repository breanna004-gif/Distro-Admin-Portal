export interface Order {

  id: string;

  orderNumber?: string;

  customerName: string;

  customerEmail?: string;

  organizationName?: string;

  organizationId?: string;

  totalAmount: number;

  itemCount: number;

  orderDate: string;

  status:
    | 'PENDING'
    | 'CONFIRMED'
    | 'PROCESSING'
    | 'READY_TO_PACK'
    | 'AWAITING_DISPATCH'
    | 'IN_TRANSIT'
    | 'SHIPPED'
    | 'DELIVERED'
    | 'CANCELLED'
    | 'FAILED'
    | 'REFUNDED';

  paymentStatus:
    | 'PENDING'
    | 'PAID'
    | 'FAILED'
    | 'REFUNDED';

  deliveryStatus:
    | 'PENDING'
    | 'ASSIGNED'
    | 'IN_TRANSIT'
    | 'DELIVERED'
    | 'FAILED';

  deliveryAddress?: string;

  createdAt?: string;

  updatedAt?: string;
}
