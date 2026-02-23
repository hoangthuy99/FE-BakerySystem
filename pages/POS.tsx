import React, { useState, useEffect, useMemo, useRef } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Grid,
  Trash2,
  Plus,
  Minus,
  Clock,
  UtensilsCrossed,
  Receipt,
  Package,
  Settings,
  Eye,
  EyeOff,
  Edit,
  MoreVertical,
  AlertCircle,
  AlertTriangle,
} from "lucide-react";
import { useStore } from "@/store/StoreContext";
import { Product, OrderType, PaymentMethod, Category, CardPaymentInfo, PosProduct } from "@/types";
import { categoryApi } from "@/api/api";
import toast from "react-hot-toast";
import Loading from "@/components/Loading";
import PaymentModal from "@/pages/PaymentModal";
import { formatDateTime } from "@/utils/date";
import { orderApi, productApi, IMAGE_BASE_URL } from "@/api/api";

// Component chính cho màn hình bán hàng POS
const POS: React.FC = () => {
  const {
    cart,
    isLoading,
    addToCart,
    removeFromCart,
    updateCartQuantity,
    clearCart,
    placeOrder,
    currentTime,
    updateProductStatus,
  } = useStore();

  const [products, setProducts] = useState<PosProduct[]>([]);
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<number | "all">("all");
  const [orderType, setOrderType] = useState<OrderType>("TAKEAWAY");
  const [categories, setCategories] = useState<Category[]>([]);

  // Chế độ admin
  const [isAdminMode, setIsAdminMode] = useState(false);

  // Modal chỉnh sửa sản phẩm
  const [editProductModal, setEditProductModal] = useState<{
    isOpen: boolean;
    product: Product | null;
  }>({ isOpen: false, product: null });

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{
    isOpen: boolean;
    x: number;
    y: number;
    product: Product | null;
  }>({
    isOpen: false,
    x: 0,
    y: 0,
    product: null,
  });

  // TAX rates
  const TAX_RATE_EAT_IN = 0.1; // 10%
  const TAX_RATE_TAKE_OUT = 0.08; // 8%

  const taxRate = orderType === "EAT_IN" ? TAX_RATE_EAT_IN : TAX_RATE_TAKE_OUT;

  const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);

  const taxAmount = Math.floor(subtotal * taxRate);
  const totalAmount = subtotal + taxAmount;
  const totalItems = cart.reduce((sum, item) => sum + Number(item.quantity), 0);

  // Ref để theo dõi click outside
  const contextMenuRef = useRef<HTMLDivElement>(null);

  // Trạng thái mở modal thanh toán
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [paymentReceived, setPaymentReceived] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);

  // GIỜ BÁN HÀNG ĐẶC BIỆT
  const currentHour = currentTime.getHours();
  const currentMinutes = currentTime.getMinutes();

  // Giờ bắt đầu bán đồ uống có cồn
  const ALCOHOL_START_HOUR = 17; // 17:00 (5 PM)
  const isAlcoholAllowed = currentHour >= ALCOHOL_START_HOUR;

  // Giờ kết thúc ăn tại chỗ (20:30)
  const isEatInAllowed = currentHour < 20 || (currentHour === 20 && currentMinutes < 30);

  // Ngưỡng cảnh báo tồn kho thấp
  const LOW_STOCK_THRESHOLD = 10;

  // KIỂM TRA LOẠI SẢN PHẨM

  /**
   * Kiểm tra sản phẩm có phải là đồ uống có cồn không
   */
  const isAlcoholicProduct = (product: Product): boolean => {
    return product.type === "ALCOHOL" || product.isAlcoholic === true;
  };

  /**
   * Kiểm tra sản phẩm có phải là đồ uống không cồn không
   */
  const isDrinkProduct = (product: Product): boolean => {
    return product.type === "DRINK";
  };

  /**
   * Kiểm tra sản phẩm có phải là bánh không
   */
  const isBakeryProduct = (product: Product): boolean => {
    return product.type === "FOOD";
  };

  /**
   * Cập nhật số lượng tồn kho trong state local
   * UI sẽ tự động cập nhật mà không cần reload
   */
  const updateLocalInventory = (productId: number, quantityChange: number) => {
    setProducts((prevProducts) =>
      prevProducts.map((p) => {
        if (Number(p.product.productId) === Number(productId) && p.inventory) {
          const newQuantity = Math.max(0, Number(p.inventory.currentQuantity) - quantityChange);
          return {
            ...p,
            inventory: {
              ...p.inventory,
              currentQuantity: newQuantity,
            },
          };
        }
        return p;
      })
    );
  };

  /**
   * Lấy số lượng tồn kho hiện tại (đã cập nhật local)
   */
  const getProductStock = (productId: number): number => {
    const productData = products.find((p) => Number(p.product.productId) === Number(productId));
    const inventory = productData?.inventory;
    return inventory ? Number(inventory.currentQuantity) : 0;
  };

  /**
   * Lấy số lượng đã có trong giỏ hàng
   */
  const getCartQuantity = (productId: number): number => {
    const item = cart.find((item) => Number(item.productId) === Number(productId));
    return item ? Number(item.quantity) : 0;
  };

  /**
   * Lấy số lượng còn lại có thể mua
   */
  const getAvailableStock = (productId: number): number => {
    const currentStock = getProductStock(productId);
    const cartQuantity = getCartQuantity(productId);
    return Math.max(0, currentStock - cartQuantity);
  };

  /**
   * Kiểm tra có thể thêm sản phẩm vào giỏ không
   */
  const canAddToCart = (
    productId: number,
    quantity: number = 1
  ): { allowed: boolean; message: string } => {
    const availableStock = getAvailableStock(productId);
    const currentStock = getProductStock(productId);
    const cartQuantity = getCartQuantity(productId);

    if (currentStock <= 0) {
      return { allowed: false, message: "在庫切れです。" };
    }

    if (availableStock < quantity) {
      return {
        allowed: false,
        message: `在庫が不足しています。\n現在の在庫: ${currentStock}個\nカート内: ${cartQuantity}個\n追加可能数: ${availableStock}個`,
      };
    }

    return { allowed: true, message: "" };
  };

  /**
   * Kiểm tra toàn bộ giỏ hàng trước khi thanh toán
   */
  const validateCartStock = (): boolean => {
    let isValid = true;

    cart.forEach((item) => {
      const productId = Number(item.productId);
      const currentStock = getProductStock(productId);
      const cartQuantity = Number(item.quantity);

      if (cartQuantity > currentStock) {
        isValid = false;
        toast.error(
          `「${item.name}」の在庫が不足しています。\n` +
            `現在の在庫: ${currentStock}個\n` +
            `カート内: ${cartQuantity}個\n` +
            `最大${currentStock}個まで購入可能です。`,
          { duration: 5000 }
        );
      }

      // Cảnh báo khi mua hết hàng
      if (
        cartQuantity === currentStock &&
        currentStock > 0 &&
        currentStock <= LOW_STOCK_THRESHOLD
      ) {
        toast.success(`「${item.name}」の在庫を全て購入します。\n残り在庫: 0個`, {
          icon: "📦",
          duration: 3000,
        });
      }
    });

    return isValid;
  };

  useEffect(() => {
    if (isPaymentModalOpen) {
      setPaymentReceived(totalAmount);
    }
  }, [isPaymentModalOpen, totalAmount]);

  // Lấy danh sách danh mục
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const res = await categoryApi.getCategories();
        setCategories(Array.isArray(res.data) ? res.data : []);
      } catch (error) {
        console.error("Failed to fetch categories:", error);
        setCategories([]);
      }
    };
    fetchCategories();
  }, []);

  // Tự động chuyển sang TAKEAWAY khi hết giờ EAT_IN
  useEffect(() => {
    if (!isEatInAllowed && orderType === "EAT_IN") {
      setOrderType("TAKEAWAY");
      toast.success("店内飲食の受付は終了しました。持ち帰りに変更しました。", { duration: 3000 });
    }
  }, [isEatInAllowed, orderType]);

  // Click outside context menu
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(event.target as Node)) {
        setContextMenu({ isOpen: false, x: 0, y: 0, product: null });
      }
    };

    if (contextMenu.isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [contextMenu.isOpen]);

  // Lấy danh sách sản phẩm POS
  useEffect(() => {
    const fetchPosProducts = async () => {
      try {
        const res = await productApi.getPOS();
        setProducts(res.data);
      } catch (e) {
        toast.error("商品一覧の取得に失敗しました");
        setProducts([]);
      }
    };
    fetchPosProducts();
  }, []);

  const filteredProducts = useMemo(() => {
    return products.filter(({ product }) => {
      if (!isAdminMode && !product.isActive) return false;

      const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory =
        selectedCategory === "all" || Number(product.categoryId) === Number(selectedCategory);

      return matchesSearch && matchesCategory;
    });
  }, [products, searchQuery, selectedCategory, isAdminMode]);

  // =============================================
  // HANDLERS - CHỈ THÊM 1 LẦN DUY NHẤT
  // =============================================

  /**
   * Xử lý thêm sản phẩm vào giỏ - HÀM DUY NHẤT
   */
  const handleAddToCart = (product: Product, inventory: any) => {
    // Check active
    if (!product.isActive) {
      toast.error("この商品は現在販売停止中です。");
      return;
    }

    // Check alcohol
    if (isAlcoholicProduct(product) && !isAlcoholAllowed) {
      toast.error(
        `酒類は${ALCOHOL_START_HOUR}:00以降のみ販売可能です。\n` +
          `(現在: ${formatDateTime(currentTime, "H:mm")})`,
        { duration: 4000 }
      );
      return;
    }

    // Check inventory
    if (!inventory) {
      toast.error("在庫情報がありません。");
      return;
    }

    const productId = Number(product.productId);
    const stockCheck = canAddToCart(productId, 1);

    if (!stockCheck.allowed) {
      toast.error(stockCheck.message, { duration: 4000 });
      return;
    }

    // THÊM VÀO GIỎ HÀNG
    addToCart(product);

    // Hiển thị số lượng còn lại
    const remainingStock = getAvailableStock(productId);
  };

  /**
   * Xử lý click vào div sản phẩm
   */
  const handleProductClick = (product: Product, inventory: any) => {
    handleAddToCart(product, inventory);
  };

  /**
   * Xử lý click vào nút Plus
   */
  const handlePlusButtonClick = (e: React.MouseEvent, product: Product, inventory: any) => {
    e.stopPropagation(); // QUAN TRỌNG: Ngăn sự kiện lan lên div
    handleAddToCart(product, inventory);
  };

  /**
   * Xử lý tăng số lượng trong giỏ hàng
   */
  const handleIncreaseQuantity = (productId: number) => {
    const stockCheck = canAddToCart(productId, 1);

    if (!stockCheck.allowed) {
      toast.error(stockCheck.message, { duration: 4000 });
      return;
    }

    // CẬP NHẬT GIỎ HÀNG
    updateCartQuantity(productId, 1);

    // Hiển thị số lượng còn lại
    const remainingStock = getAvailableStock(productId);
    toast.success(`数量を増やしました。残り在庫: ${remainingStock}個`, {
      icon: "➕",
      duration: 1500,
    });
  };

  /**
   * Xử lý giảm số lượng trong giỏ hàng
   */
  const handleDecreaseQuantity = (productId: number, currentQuantity: number) => {
    // CẬP NHẬT UI LOCAL (tăng tồn kho)

    if (currentQuantity === 1) {
      removeFromCart(productId);
      toast.success(`商品をカートから削除しました`, { icon: "🗑️", duration: 1500 });
    } else {
      updateCartQuantity(productId, -1);
      toast.success(`数量を減らしました`, { icon: "➖", duration: 1500 });
    }
  };

  /**
   * Xử lý clear cart - TRẢ LẠI TỒN KHO
   */
  const handleClearCart = () => {
    clearCart();
    toast.success("カートを空にしました");
  };

  /**
   * Xử lý thanh toán - CẬP NHẬT UI NGAY SAU KHI THÀNH CÔNG
   */
  const handleCheckout = async (paymentMethod: PaymentMethod, cardInfo?: CardPaymentInfo) => {
    // Kiểm tra tồn kho
    if (!validateCartStock()) {
      return;
    }

    setIsProcessing(true);

    try {
      await orderApi.createOrder({
        orderType,
        paymentMethod,
        paymentReceived,
        items: cart.map((item) => ({
          productId: Number(item.productId),
          quantity: Number(item.quantity),
        })),
      });

      toast.success("注文が正常に完了しました");

      // Clear giỏ hàng và đóng modal
      clearCart();
      setIsPaymentModalOpen(false);

      // Fetch lại dữ liệu từ server để đồng bộ
      const res = await productApi.getPOS();
      setProducts(res.data);
    } catch (e) {
      console.error("Checkout error:", e);
      toast.error("決済に失敗しました");
    } finally {
      setIsProcessing(false);
    }
  };

  /**
   * Xử lý ẩn/hiện sản phẩm
   */
  const handleToggleProductStatus = async (productId: number, currentStatus: boolean) => {
    try {
      const newStatus = !currentStatus;
      await updateProductStatus(productId, newStatus);

      // Cập nhật UI ngay lập tức
      setProducts((prev) =>
        prev.map((p) =>
          Number(p.product.productId) === Number(productId)
            ? { ...p, product: { ...p.product, isActive: newStatus } }
            : p
        )
      );

      toast.success(newStatus ? "商品を販売再開しました" : "商品を販売停止しました");
    } catch (error) {
      console.error("Error updating product status:", error);
      toast.error("ステータスの更新に失敗しました");
    }
  };

  const goToEditProduct = (productId?: number) => {
    if (!productId || isNaN(productId)) {
      console.error("Invalid productId:", productId);
      toast.error("商品IDが不正です");
      return;
    }

    navigate(`/orders/manage/${productId}`);
  };

  const goToInventory = () => {
    navigate("/inventory");
  };

  const openEditProductModal = (product: Product) => {
    setEditProductModal({ isOpen: true, product });
    setContextMenu({ isOpen: false, x: 0, y: 0, product: null });
  };

  const handleProductMenuClick = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    setContextMenu({
      isOpen: true,
      x: e.clientX,
      y: e.clientY,
      product,
    });
  };

  const closeContextMenu = () => {
    setContextMenu({ isOpen: false, x: 0, y: 0, product: null });
  };

  const handleToggleFromContextMenu = () => {
    if (contextMenu.product) {
      handleToggleProductStatus(
        Number(contextMenu.product.productId),
        contextMenu.product.isActive
      );
      closeContextMenu();
    }
  };

  const handleGoToInventoryFromContextMenu = () => {
    goToInventory();
    closeContextMenu();
  };

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50">
        <Loading message="商品を読み込み中..." />
      </div>
    );
  }

  return (
    <div className="flex h-full bg-slate-50 font-sans text-slate-800">
      {/* LEFT SIDE: Products */}
      <div className="flex h-full flex-1 flex-col overflow-hidden">
        {/* Header */}
        <div className="z-10 border-b border-slate-200 bg-white px-6 py-4 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-800">
                <UtensilsCrossed className="h-6 w-6 text-orange-600" />
                商品一覧
              </h2>

              {/* Admin mode toggle */}
              <button
                onClick={() => setIsAdminMode(!isAdminMode)}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  isAdminMode
                    ? "bg-purple-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
                {isAdminMode ? "管理者モード" : "通常モード"}
              </button>

              {/* Link to inventory */}
              <button
                onClick={goToInventory}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition-all hover:bg-slate-100 hover:text-orange-600"
              >
                <Package className="h-3.5 w-3.5" />
                在庫管理
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-4 py-1.5 text-sm font-semibold text-slate-600">
                <Clock className="h-4 w-4 text-orange-500" />
                {formatDateTime(currentTime, "HH:mm:ss")}
              </div>
              {!isAlcoholAllowed && (
                <span className="rounded-full bg-slate-200 px-2 py-1 text-[10px] text-slate-600">
                  🍺 {ALCOHOL_START_HOUR}:00〜
                </span>
              )}
            </div>
          </div>

          <div className="mb-4 flex gap-4">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="商品を検索..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-4 pl-10 text-slate-700 transition-all outline-none focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-200"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="scrollbar-hide flex space-x-2 overflow-x-auto pb-1">
            <button
              onClick={() => setSelectedCategory("all")}
              className={`rounded-full px-4 py-2 text-sm font-bold transition-all ${
                selectedCategory === "all"
                  ? "bg-orange-600 text-white shadow-lg"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              すべて
            </button>
            {categories.map((cat) => (
              <button
                key={cat.categoryId}
                onClick={() => setSelectedCategory(cat.categoryId)}
                className={`rounded-full px-4 py-2 text-sm font-bold whitespace-nowrap transition-all ${
                  selectedCategory === cat.categoryId
                    ? "bg-orange-600 text-white shadow-lg shadow-orange-200"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto bg-slate-50 p-6">
          <div className="grid grid-cols-2 gap-4 pb-20 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filteredProducts.map(({ product, inventory }) => {
              const productId = Number(product.productId);
              const stock = Number(inventory?.currentQuantity ?? 0);
              const cartQuantity = getCartQuantity(productId);
              const availableStock = stock - cartQuantity;

              // Kiểm tra loại sản phẩm
              const isAlcohol = isAlcoholicProduct(product);
              const isDrink = isDrinkProduct(product);
              const isBakery = isBakeryProduct(product);

              // Các trạng thái
              const isAlcoholRestricted = isAlcohol && !isAlcoholAllowed;
              const isOutOfStock = stock <= 0;
              const isLowStock = availableStock > 0 && availableStock <= LOW_STOCK_THRESHOLD;
              const isDisabled = isOutOfStock || isAlcoholRestricted || !product.isActive;

              return (
                <div
                  key={`${product.productId}-${product.name}`}
                  onClick={() => !isDisabled && handleProductClick(product, inventory)}
                  className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-all ${
                    isDisabled
                      ? "cursor-not-allowed border-slate-100 opacity-60 grayscale"
                      : "cursor-pointer border-slate-100 hover:-translate-y-1 hover:border-orange-300 hover:shadow-lg"
                  } ${!product.isActive ? "border-dashed border-red-300 bg-red-50/30" : ""} ${isLowStock && !isDisabled ? "border-orange-200 ring-1 ring-orange-300" : ""} `}
                >
                  {/* Product image */}
                  <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                    <img
                      src={`${IMAGE_BASE_URL}/${product.imageUrl}`}
                      alt={product.name}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src =
                          "https://via.placeholder.com/400x300?text=No+Image";
                      }}
                    />

                    {/* Stock badge */}
                    {inventory && (
                      <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
                        {isLowStock && !isOutOfStock && (
                          <span className="animate-pulse rounded-full bg-orange-500 p-1 text-white shadow-sm">
                            <AlertTriangle className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-bold shadow-sm backdrop-blur-md ${
                            stock <= 0
                              ? "bg-slate-800 text-white"
                              : availableStock <= LOW_STOCK_THRESHOLD
                                ? "bg-red-500 text-white"
                                : "bg-white/90 text-slate-800"
                          } `}
                        >
                          {stock <= 0 ? "在庫なし" : `残り ${availableStock}`}
                        </span>
                      </div>
                    )}
                    {/* Alcohol restriction overlay */}
                    {isAlcoholRestricted && (
                      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[2px]">
                        <div className="flex h-full items-center justify-center">
                          <span className="relative top-4 rounded-md border border-white/30 bg-black/40 px-3 py-1 text-sm font-bold text-white">
                            17:00~ 販売
                          </span>
                        </div>
                      </div>
                    )}
                    {/* Out of stock */}
                    {isOutOfStock && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px]">
                        <span className="rotate-[-12deg] rounded-md border-2 border-white px-4 py-1 text-xl font-black tracking-widest text-white uppercase">
                          Sold Out
                        </span>
                      </div>
                    )}

                    {/* Admin menu */}
                    {isAdminMode && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleProductMenuClick(e, product);
                        }}
                        className="absolute right-2 bottom-2 z-20 rounded-full bg-white/90 p-1.5 text-slate-600 opacity-0 shadow-sm transition-all group-hover:opacity-100 hover:bg-white hover:text-orange-600"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Product info */}
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between">
                      <h3 className="mb-1 line-clamp-2 text-sm font-bold text-slate-700">
                        {product.name}
                      </h3>
                    </div>

                    <div className="mt-auto flex items-end justify-between">
                      <div className="flex flex-col">
                        <p className="rounded-full bg-orange-50 px-2 py-1 text-lg font-bold text-orange-600">
                          ¥{Number(product.price).toLocaleString()}
                        </p>
                      </div>

                      {!isDisabled && availableStock > 0 && (
                        <div
                          className="flex gap-1 rounded-full bg-orange-50 p-1.5 text-orange-600 opacity-0 transition-opacity group-hover:opacity-100"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => handlePlusButtonClick(e, product, inventory)}
                            className="rounded-full p-1 hover:bg-orange-100"
                            aria-label="カートに追加"
                          >
                            <Plus className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              goToEditProduct(product.productId);
                            }}
                            className="rounded-full p-1 hover:bg-orange-100"
                            aria-label="商品編集"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT SIDE: Cart */}
      <div className="z-20 flex h-full w-96 flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Order Type Selector */}
        <div className="border-b border-slate-200 bg-slate-50 p-4">
          <div className="flex rounded-lg bg-slate-200 p-1">
            <button
              onClick={() => isEatInAllowed && setOrderType("EAT_IN")}
              disabled={!isEatInAllowed}
              className={`flex flex-1 flex-col items-center justify-center rounded-md py-2 text-sm font-bold transition-all ${orderType === "EAT_IN" ? "bg-white text-orange-600 shadow-sm" : "text-slate-500 hover:text-slate-600"} ${!isEatInAllowed ? "cursor-not-allowed opacity-50" : ""} `}
            >
              <span>店内 (Eat-in)</span>
              {!isEatInAllowed && (
                <span className="text-[10px] font-normal text-red-500">20:30終了</span>
              )}
            </button>
            <button
              onClick={() => setOrderType("TAKEAWAY")}
              className={`flex-1 rounded-md py-2 text-sm font-bold transition-all ${orderType === "TAKEAWAY" ? "bg-white text-orange-600 shadow-sm" : "text-slate-500 hover:text-slate-600"} `}
            >
              持ち帰り
            </button>
          </div>
        </div>

        {/* Cart Header */}
        <div className="flex items-center justify-between border-b border-dashed border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-slate-400" />
            <h2 className="text-lg font-bold text-slate-700">現在の注文</h2>
          </div>
          <button
            onClick={handleClearCart}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-red-500 transition-colors hover:bg-red-50"
            disabled={cart.length === 0}
          >
            <Trash2 className="h-3.5 w-3.5" /> 全削除
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 space-y-1 overflow-y-auto bg-slate-50/50 p-4">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-slate-400">
              <div className="mb-4 rounded-full bg-slate-100 p-6">
                <Grid className="h-10 w-10 text-slate-300" />
              </div>
              <p className="font-medium">カートは空です</p>
              <p className="text-sm">商品をタップして追加してください</p>
            </div>
          ) : (
            cart.map((item) => {
              const productId = Number(item.productId);
              const currentStock = getProductStock(productId);
              const cartQuantity = Number(item.quantity);
              const availableStock = currentStock - cartQuantity;
              const isNearOutOfStock = availableStock <= LOW_STOCK_THRESHOLD && availableStock > 0;
              const isOutOfStock = currentStock <= 0;

              return (
                <div
                  key={item.productId}
                  className={`group flex items-center justify-between rounded-xl border p-3 shadow-sm transition-all ${isNearOutOfStock ? "border-orange-200 bg-orange-50/30" : "border-transparent bg-white hover:border-orange-200"} `}
                >
                  <div className="flex-1 pr-3">
                    <div className="flex items-center gap-1">
                      <h4 className="line-clamp-1 text-sm font-bold text-slate-800">{item.name}</h4>
                      {/* Icon cảnh báo tồn kho thấp */}
                      {isNearOutOfStock && (
                        <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 text-orange-500" />
                      )}
                    </div>
                    <p className="mt-1 text-sm font-bold text-orange-600">
                      ¥{Number(item.price).toLocaleString()}
                    </p>

                    {/* Hiển thị tồn kho còn lại */}
                    <p
                      className={`mt-0.5 flex items-center gap-1 text-[10px] ${
                        isOutOfStock
                          ? "text-red-600"
                          : isNearOutOfStock
                            ? "text-orange-600"
                            : "text-slate-400"
                      }`}
                    >
                      {isNearOutOfStock && <AlertTriangle className="h-3 w-3" />}
                      在庫残り: {availableStock}個
                      {isNearOutOfStock && !isOutOfStock && " (残りわずか)"}
                      {isOutOfStock && " (在庫切れ)"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-1">
                    <button
                      onClick={() => handleDecreaseQuantity(productId, cartQuantity)}
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-slate-600 shadow-sm transition-colors hover:text-orange-600"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>

                    <span className="w-4 text-center text-sm font-bold text-slate-800">
                      {cartQuantity}
                    </span>

                    <button
                      onClick={() => handleIncreaseQuantity(productId)}
                      disabled={availableStock <= 0 || isOutOfStock}
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-slate-600 shadow-sm transition-colors hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-slate-600"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer / Checkout */}
        <div className="z-30 bg-white p-6 shadow-[0_-4px_20px_-5px_rgba(0,0,0,0.1)]">
          {/* Subtotal */}
          <div className="mb-2 flex justify-between text-sm text-slate-500">
            <span>小計（税抜・{totalItems}点）</span>
            <span>¥{subtotal.toLocaleString()}</span>
          </div>

          {/* Tax */}
          <div className="mb-3 flex justify-between text-sm text-slate-500">
            <span>消費税（{orderType === "EAT_IN" ? "10%" : "8%"}）</span>
            <span>¥{taxAmount.toLocaleString()}</span>
          </div>

          {/* Total */}
          <div className="mb-6 flex items-end justify-between border-t border-dashed border-slate-200 pt-4">
            <span className="text-lg font-bold text-slate-800">合計（税込）</span>
            <span className="text-3xl font-extrabold tracking-tight text-orange-600">
              ¥{totalAmount.toLocaleString()}
            </span>
          </div>

          <button
            onClick={() => setIsPaymentModalOpen(true)}
            disabled={cart.length === 0}
            className="w-full rounded-xl bg-slate-900 py-4 text-lg font-bold text-white shadow-lg shadow-slate-200 transition-all hover:-translate-y-0.5 hover:bg-orange-600 hover:shadow-orange-200 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
          >
            会計に進む
          </button>
        </div>
      </div>

      {/* Payment Modal */}
      <PaymentModal
        isOpen={isPaymentModalOpen}
        totalAmount={totalAmount}
        isProcessing={isProcessing}
        onClose={() => setIsPaymentModalOpen(false)}
        onConfirm={handleCheckout}
      />

      {/* Edit Product Modal */}
      {editProductModal.isOpen && editProductModal.product && (
        <div className="animate-in fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="animate-in zoom-in-95 w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
              <h3 className="text-lg font-bold text-slate-800">商品管理</h3>
              <button
                onClick={() => setEditProductModal({ isOpen: false, product: null })}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                <Plus className="h-6 w-6 rotate-45" />
              </button>
            </div>

            <div className="p-6">
              <div className="mb-6 flex items-center gap-4">
                <div className="h-16 w-16 overflow-hidden rounded-xl border border-slate-200">
                  <img
                    src={
                      editProductModal.product.imageUrl?.startsWith("http")
                        ? editProductModal.product.imageUrl
                        : `${IMAGE_BASE_URL}/${editProductModal.product.imageUrl}`
                    }
                    alt={editProductModal.product.name}
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src =
                        "https://via.placeholder.com/100?text=No+Image";
                    }}
                  />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-slate-800">
                    {editProductModal.product.name}
                  </h4>
                  <p className="text-sm text-slate-500">
                    ¥{Number(editProductModal.product.price).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <button
                  onClick={() =>
                    handleToggleProductStatus(
                      Number(editProductModal.product!.productId),
                      editProductModal.product!.isActive
                    )
                  }
                  className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition-all ${
                    editProductModal.product!.isActive
                      ? "bg-red-50 text-red-600 hover:bg-red-100"
                      : "bg-green-50 text-green-600 hover:bg-green-100"
                  }`}
                >
                  {editProductModal.product!.isActive ? (
                    <>
                      <EyeOff className="h-4 w-4" />
                      販売停止にする
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" />
                      販売再開する
                    </>
                  )}
                </button>

                <button
                  onClick={goToInventory}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 hover:text-orange-600"
                >
                  <Package className="h-4 w-4" />
                  在庫管理ページへ
                </button>

                <div className="border-t border-slate-100 pt-4">
                  <p className="text-center text-xs text-slate-500">
                    詳細編集は商品管理ページから行ってください
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 bg-slate-50 p-4">
              <button
                onClick={() => setEditProductModal({ isOpen: false, product: null })}
                className="w-full rounded-xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Context Menu */}
      {contextMenu.isOpen && contextMenu.product && (
        <div
          ref={contextMenuRef}
          className="fixed z-50 w-48 rounded-xl border border-slate-200 bg-white shadow-2xl"
          style={{
            left: `${Math.min(contextMenu.x, window.innerWidth - 200)}px`,
            top: `${Math.min(contextMenu.y, window.innerHeight - 200)}px`,
          }}
        >
          <div className="py-2">
            <button
              onClick={handleToggleFromContextMenu}
              className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-bold text-slate-700 hover:bg-slate-50 hover:text-orange-600 ${
                contextMenu.product.isActive ? "text-red-600" : "text-green-600"
              }`}
            >
              {contextMenu.product.isActive ? (
                <>
                  <EyeOff className="h-4 w-4" />
                  <span>販売停止</span>
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" />
                  <span>販売再開</span>
                </>
              )}
            </button>

            <button
              onClick={handleGoToInventoryFromContextMenu}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-bold text-slate-700 hover:bg-slate-50 hover:text-orange-600"
            >
              <Package className="h-4 w-4" />
              <span>在庫管理</span>
            </button>

            <button
              onClick={() => openEditProductModal(contextMenu.product!)}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-bold text-slate-700 hover:bg-slate-50 hover:text-orange-600"
            >
              <Edit className="h-4 w-4" />
              <span>詳細編集</span>
            </button>
          </div>
        </div>
      )}

      {/* Admin mode warning */}
      {isAdminMode && (
        <div className="fixed bottom-4 left-4 z-40 animate-pulse">
          <div className="flex items-center gap-2 rounded-full bg-purple-600 px-4 py-2 text-xs font-bold text-white shadow-lg">
            <AlertCircle className="h-3.5 w-3.5" />
            管理者モード
          </div>
        </div>
      )}
    </div>
  );
};

export default POS;
