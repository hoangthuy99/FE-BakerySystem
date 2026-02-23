// ================== PRODUCT ==================

// Loại sản phẩm
export type ProductType = "FOOD" | "DRINK" | "ALCOHOL" | "MERCHANDISE";

// Danh mục sản phẩm
export interface Category {
  categoryId: number;
  name: string;
}

// Thông tin sản phẩm
export interface Product {
  productId: number;
  name: string;
  price: number; // ¥
  type: ProductType;
  isAlcoholic: boolean;
  categoryId: number;
  qty: number;
  imageUrl: string;
  isActive: boolean;
}

// ================== INVENTORY ==================

export interface Inventory {
  productId: number;
  currentQuantity: number;
  minThreshold: number;
  lastUpdated: string;
}
export interface PosProduct {
  product: Product;
  inventory: Inventory | null;
}

// ================== ORDER ==================

export type OrderType = "EAT_IN" | "TAKEAWAY";
export type PaymentMethod = "CASH" | "CARD" | "QR";

// Thông tin thẻ (nếu cần)
export interface CardPaymentInfo {
  cardNumber: string;
  expiry: string;
  cvv: string;
  holderName: string;
}

// Item trong đơn hàng (response)
export interface OrderItem {
  itemId: number;
  name: string;
  quantity: number;
  unitPrice: number;
  product: {
    productId: number;
    productName: string;
  };
}

// Đơn hàng
export interface Order {
  orderId: number;
  code: string;
  orderTime: string;
  orderType: OrderType;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentReceived: number;
  changeAmount: number;
  items: OrderItem[];
}

// ================== CART ==================

// Item trong giỏ hàng
export interface CartItem extends Product {
  quantity: number;
}

// ================== SHIFT ==================

export interface Shift {
  shiftId: string;
  name: string;
  startTime: string;
  endTime: string;
}

// ================== INVENTORY EXTENDED ==================

export interface InventoryExtended extends Inventory {
  businessDate: string;
  startOfDayQuantity: number;
  reorderPoint: number;
  averageDailySales: number;
}

// ================== FACTORY ==================

export type FactoryRequestStatus = "PENDING" | "PARTIAL" | "DELIVERED" | "CANCELLED";

export interface FactoryRequestExtended {
  requestId: string;
  productId: string;
  productName: string;
  requestQuantity: number;
  deliveredQuantity: number;
  createdAt: string;
  etaAt: string;
  note?: string;
  status: FactoryRequestStatus;
  businessDate: string;
}

// ================== SALES ==================

export interface DailySalesSummary {
  productId: string;
  businessDate: string;
  totalSold: number;
}

// ================== AUTO ORDER ==================

export interface AutoOrderCheckResult {
  productId: string;
  productName: string;
  currentStock: number;
  reorderPoint: number;
  shouldOrder: boolean;
  suggestedQuantity: number;
  skipReason?: string;
}
