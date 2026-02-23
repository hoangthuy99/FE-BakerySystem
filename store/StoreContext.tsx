/**
 * @authors Huynh and Hue
 */

// Global Store - Quản lý state chung: products, inventory, cart, orders, time
import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { Product, Inventory, Order, CartItem, OrderType, PaymentMethod } from "@/types";
import { productApi, inventoryApi, orderApi } from "@/api/api";
import { dateHelper } from "@/utils/date";
import toast from "react-hot-toast";

// Định nghĩa kiểu dữ liệu cho Context
interface StoreContextType {
  products: Product[]; // Danh sách sản phẩm
  inventory: Inventory[]; // Danh sách tồn kho
  orders: Order[]; // Danh sách đơn hàng
  cart: CartItem[]; // Giỏ hàng hiện tại
  isLoading: boolean; // Đang tải dữ liệu
  addToCart: (product: Product) => void; // Thêm vào giỏ
  removeFromCart: (productId: number) => void; // Xóa khỏi giỏ
  updateCartQuantity: (productId: number, delta: number) => void; // Cập nhật số lượng
  clearCart: () => void; // Xóa giỏ hàng
  placeOrder: (
    // Đặt đơn hàng
    orderType: OrderType,
    paymentMethod: PaymentMethod,
    receivedAmount: number
  ) => Promise<boolean>;
  updateInventory: (productId: number, newQuantity: number) => void; // Cập nhật tồn kho
  refreshInventory: () => Promise<void>; // Refresh inventory từ API
  updateProductStatus: (productId: number, isActive: boolean) => Promise<void>; // Cập nhật trạng thái sản phẩm
  // Quản lý thời gian (simulation mode)
  currentTime: Date; // Thời gian hiện tại
  setSimulationTime: (date: Date) => void; // Đặt thời gian giả lập
  resetSimulation: () => void; // Reset về thời gian thực
  isSimulationMode: boolean; // Đang ở chế độ giả lập?
  // Quản lý ngày kinh doanh
  businessDate: string; // Ngày kinh doanh hiện tại (YYYY-MM-DD)
}

// API Error type
class ApiError extends Error {
  response?: any;

  constructor(message: string, response?: any) {
    super(message);
    this.response = response;
  }
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

// Hàm lấy ngày kinh doanh hiện tại
const getCurrentBusinessDate = (): string => {
  return dateHelper().format("YYYY-MM-DD");
};

// Hàm lấy products từ API
const getProducts = async (filters?: { is_active?: boolean }): Promise<Product[]> => {
  try {
    const response = await productApi.getProducts();

    const rawProducts = Array.isArray(response.data) ? response.data : [];

    let filteredProducts = rawProducts;

    if (filters?.is_active !== undefined) {
      filteredProducts = rawProducts.filter((p: any) => Boolean(p.is_active) === filters.is_active);
    }

    return filteredProducts.map((product: any) => ({
      ...product,
      productId: String(product.product_id ?? ""),
      categoryId: String(product.category_id ?? ""),
      price: Number(product.price ?? 0),
      isAlcoholic: Boolean(product.is_alcoholic),
      isActive: Boolean(product.is_active),
    }));
  } catch (error) {
    console.error("Error fetching products:", error);
    throw new ApiError("Failed to fetch products", error);
  }
};

// Hàm lấy inventory từ API
const getAllInventory = async (): Promise<Inventory[]> => {
  try {
    const response = await inventoryApi.getInventory();

    const rawInventory = Array.isArray(response.data) ? response.data : [];

    return rawInventory.map((item: any) => ({
      ...item,
      productId: String(item.product_id ?? ""),
      currentQuantity: Number(item.current_quantity ?? 0),
      minThreshold: Number(item.min_threshold ?? 0),
      lastUpdated: item.last_updated ?? "",
    }));
  } catch (error) {
    console.error("Error fetching inventory:", error);
    throw new ApiError("Failed to fetch inventory", error);
  }
};

// Provider component - bọc toàn bộ app
export const StoreProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // State chính
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // State quản lý thời gian
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [isSimulationMode, setIsSimulationMode] = useState<boolean>(false);

  // State quản lý ngày kinh doanh
  const [businessDate] = useState<string>(getCurrentBusinessDate());

  // Timer: cập nhật thời gian mỗi giây (chỉ khi không simulation)
  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    if (!isSimulationMode) {
      timer = setInterval(() => {
        setCurrentTime(new Date());
      }, 1000); // Update every second
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isSimulationMode]);

  // Bật chế độ giả lập thời gian
  const setSimulationTime = (date: Date) => {
    setIsSimulationMode(true);
    setCurrentTime(date);
  };

  // Tắt giả lập, về thời gian thực
  const resetSimulation = () => {
    setIsSimulationMode(false);
    setCurrentTime(new Date());
  };

  // Fetch products và inventory khi mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const [productsData, inventoryData] = await Promise.all([
          getProducts({ is_active: true }),
          getAllInventory(),
        ]);
        setProducts(productsData);
        setInventory(inventoryData);
      } catch (error) {
        console.error("Failed to fetch data:", error);
        if (error instanceof ApiError) {
          toast.error(`データの読み込みに失敗しました: ${error.message}`);
        } else {
          toast.error("サーバーに接続できません。接続を確認してください。");
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  // Kiểm tra sản phẩm có quản lý tồn kho không (có entry trong inventory)
  const isStockManaged = (product: Product | undefined) => {
    if (!product) return false;
    return inventory.some((inv) => inv.productId === product.productId);
  };

  // Thêm sản phẩm vào giỏ (kiểm tra tồn kho nếu có)
  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.productId);
      if (existing) {
        // Kiểm tra tồn kho nếu sản phẩm có quản lý stock
        if (isStockManaged(product)) {
          const stock = inventory.find((inv) => inv.productId === product.productId);
          const stockQty = Number(stock?.currentQuantity) || 0;
          const currentQty = Number(existing.quantity) || 0;

          if (stock && currentQty >= stockQty) {
            toast.error("在庫不足です。");
            return prev;
          }
        }
        return prev.map((item) =>
          item.productId === product.productId
            ? {
                ...item,
                quantity: Number(item.quantity) + 1,
              }
            : item
        );
      }
      return [
        ...prev,
        {
          ...product,
          quantity: 1,
          price: Number(product.price) || 0,
        },
      ];
    });
  };

  // Xóa sản phẩm khỏi giỏ
  const removeFromCart = (productId: number) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  // Cập nhật số lượng trong giỏ (+ hoặc -)
  const updateCartQuantity = (productId: number, delta: number) => {
    setCart((prev) => {
      return prev.map((item) => {
        if (Number(item.productId) === Number(productId)) {
          const currentQty = Number(item.quantity) || 0;
          const newQty = currentQty + delta;

          if (newQty <= 0) return item; // Không cho về 0

          const product = products.find((p) => Number(p.productId) === productId);

          // Kiểm tra tồn kho nếu có quản lý
          if (product && isStockManaged(product)) {
            const stock = inventory.find((inv) => Number(inv.productId) === productId);
            const stockQty = Number(stock?.currentQuantity) || 0;

            if (stock && newQty > stockQty) {
              toast.error("在庫不足です。");
              return item;
            }
          }
          return { ...item, quantity: newQty };
        }
        return item;
      });
    });
  };

  // Xóa toàn bộ giỏ hàng
  const clearCart = () => setCart([]);

  // Cập nhật số lượng tồn kho local
  const updateInventory = (productId: number, newQuantity: number) => {
    setInventory((prev) =>
      prev.map((item) =>
        Number(item.productId) === productId
          ? {
              ...item,
              currentQuantity: Number(newQuantity) || 0,
              lastUpdated: dateHelper().toISOString(),
            }
          : item
      )
    );

    // Refresh from API in background
    refreshInventory();
  };

  // Refresh inventory từ API
  const refreshInventory = async () => {
    try {
      const updatedInventory = await getAllInventory();
      setInventory(updatedInventory);
    } catch (error) {
      console.error("Failed to refresh inventory:", error);
    }
  };

  // Cập nhật trạng thái sản phẩm
  const updateProductStatus = async (productId: number, isActive: boolean): Promise<void> => {
    try {
      // In a real app, you would call API to update product status
      // For now, update locally and refresh
      setProducts((prev) =>
        prev.map((p) => (Number(p.productId) === productId ? { ...p, is_active: isActive } : p))
      );

      // Refresh products from API
      const updatedProducts = await getProducts();
      setProducts(updatedProducts);

      toast.success(isActive ? "商品を販売再開しました" : "商品を販売停止しました");
    } catch (error) {
      console.error("Error updating product status:", error);
      toast.error("ステータスの更新に失敗しました");
      throw error;
    }
  };

  // Đặt đơn hàng: gọi API, refresh inventory, clear cart
  const placeOrder = async (
    orderType: OrderType,
    paymentMethod: PaymentMethod,
    receivedAmount: number
  ): Promise<boolean> => {
    if (cart.length === 0) return false;

    try {
      // Chuẩn bị items cho API
      const orderItems = cart.map((item) => ({
        productId: item.productId,
        quantity: Number(item.quantity) || 0,
        name: item.name,
        unitPrice: Number(item.price) || 0,
      }));

      // Calculate total amount
      const totalAmount = orderItems.reduce(
        (sum, item) => sum + Number(item.unitPrice) * Number(item.quantity),
        0
      );

      const changeAmount = Math.max(0, Number(receivedAmount) - totalAmount);

      // Gọi API tạo đơn
      const response = await orderApi.createOrder({
        orderType,
        paymentMethod,
        paymentReceived: receivedAmount,
        items: orderItems.map((item) => ({
          productId: Number(item.productId),
          quantity: item.quantity,
        })),
      });

      // Create order object for local state
      const newOrder: Order = {
        orderId: response.data.order_id?.toString() || Date.now().toString(),
        code: response.data.code || "",
        orderTime: new Date().toISOString(),
        orderType,
        totalAmount: Number(totalAmount) || 0,
        paymentMethod,
        paymentReceived: Number(receivedAmount) || 0,
        changeAmount: Number(changeAmount) || 0,
        items: [],
      };

      // Thêm vào state local
      setOrders((prev) => [newOrder, ...prev]);

      // Refresh inventory từ API
      try {
        await refreshInventory();
      } catch (error) {
        console.error("Failed to refresh inventory:", error);
      }

      // Xóa giỏ hàng
      setCart([]);
      toast.success("ご会計が完了されました。");
      return true;
    } catch (error) {
      console.error("Failed to place order:", error);
      let errorMessage = "サーバーに接続できません。再度お試しください。";

      if (error instanceof ApiError) {
        // Try to extract error message from backend response
        if (error.response) {
          if (typeof error.response === "string") {
            errorMessage = error.response;
          } else if (error.response.data?.message) {
            errorMessage = error.response.data.message;
          } else if (error.response.data?.error) {
            errorMessage = error.response.data.error;
          }
        }
        toast.error(`注文の作成に失敗しました: ${errorMessage}`);
      } else {
        toast.error(errorMessage);
      }
      return false;
    }
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        inventory,
        orders,
        cart,
        isLoading,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        placeOrder,
        updateInventory,
        refreshInventory,
        updateProductStatus,
        currentTime,
        setSimulationTime,
        resetSimulation,
        isSimulationMode,
        businessDate,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

// Hook để sử dụng Store trong components
export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used within StoreProvider");
  return context;
};
