import axios from "axios";
import { OrderType, PaymentMethod } from "@/types";

// Sửa: Thay process.env bằng import.meta.env
const BASE_URL = `${import.meta.env.VITE_API_BASE_URL}/app`;
export const IMAGE_BASE_URL = `${import.meta.env.VITE_API_BASE_URL}/uploads`;

// Cấu hình Axios để dễ dàng tái sử dụng
const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Export instance api để sử dụng trong các file khác

// API Product
export const productApi = {
  createProduct: (data: FormData) => {
    const config = {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    };
    return api.post("/products/add-product", data, config);
  },
  updateProduct: (productId: number, data: FormData) => {
    const config = {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    };
    return api.put(`/products/${productId}`, data, config);
  },
  getProducts: () => api.get("/products"),
  getProductById: (productId: number) => api.get(`/products/${productId}`),
  getPOS: () => api.get("/products/product-pos"),
};

// API Category
export const categoryApi = {
  getCategories: () => api.get("/category/all"),
};

// API Order
export const orderApi = {
  createOrder: (data: {
    orderType: OrderType;
    paymentMethod: PaymentMethod;
    paymentReceived: number;
    items: Array<{
      productId: number;
      quantity: number;
    }>;
  }) => api.post("/orders", data),
  getOrdersByDate: (date: string, type?: OrderType) =>
    api.get("/orders", {
      params: {
        date,
        type,
      },
    }),

  getOrderById: (orderId: number) => api.get(`/orders/${orderId}`),
};

// API Inventory
export const inventoryApi = {
  getInventory: () => api.get("/inventory"),
  updateInventory: (productId: number, quantity: number) =>
    api.patch(`/inventory/${productId}?currentQuantity=${quantity}`),
  getInventoryByProductId: (productId: number) => api.get(`/inventory/${productId}`),
  getAdjustInventory: (productId: number) => api.patch(`/inventory/${productId}`),
  getLowStock: () => api.get("/inventory/low-stock"),
  resetDailyInventory: () => api.post("/inventory/reset-daily"),
  updateThreshold: (productId: number, reorderPoint: number, startOfDayQuantity: number) =>
    api.patch(`/inventory/${productId}/thresholds`, {
      reorder_point: reorderPoint,
      start_of_day_quantity: startOfDayQuantity,
    }),
};

// API Analytics
export const analyticsApi = {
  // Dashboard tổng hợp
  getDashboard: () => api.get("analytics/dashboard"),
  // API riêng cho top products

  // API riêng cho hourly sales
  getHourlySales: (date?: string) =>
    api.get("analytics/hourly-sales", {
      params: { date },
    }),
};

export const factoryRequestApi = {
  getFactoryRequests: (params?: { date?: string; status?: string }) =>
    api.get("/factory-requests", { params }),
  // Tạo yêu cầu nhà máy
  createFactoryRequest: (data: {
    productId: number;
    quantity: number;
    etaAt: string; // ISO string
  }) => api.post("/factory-requests", data),
  // Cập nhật trạng thái request
  updateFactoryRequestStatus: (
    requestId: number,
    status: "PENDING" | "PARTIAL" | "DELIVERED" | "CANCELLED"
  ) =>
    api.patch(`/factory-requests/${requestId}/status`, null, {
      params: { status },
    }),
  // API nhận hàng (receive)
  receiveFactoryRequest: (requestId: number, data: { deliveredQuantity: number }) =>
    api.put(`/factory-requests/${requestId}/receive`, data),
  // Gợi ý số lượng cần đặt
  getSuggestedQuantity: (productId: number) =>
    api.get("/factory-requests/suggested-quantity", {
      params: { productId },
    }),
};

// Default export
export default api;
