import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  FileText,
  ListOrdered,
  X,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Wallet,
  Receipt,
} from "lucide-react";
import { Order } from "@/types";
import { ORDER_TYPE_LABEL } from "@/utils/autoOrder";
import { orderApi } from "@/api/api";
import Loading from "@/components/Loading";
import { formatDateTime, dateHelper as dayjs } from "@/utils/date";

const HistoryPage: React.FC = () => {
  /* ================= STATE ================= */
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"daily" | "product">("daily");
  const [expandedOrder, setExpandedOrder] = useState<Order | null>(null);

  // ngày đang chọn (mặc định: hôm nay)
  const [selectedDate, setSelectedDate] = useState(dayjs().format("YYYY-MM-DD"));

  /* ================= FETCH ================= */
  useEffect(() => {
    const fetchOrders = async () => {
      try {
        setLoading(true);
        const res = await orderApi.getOrdersByDate(selectedDate);
        setOrders(res.data || []);
      } catch (error) {
        console.error("Error fetching orders:", error);
        setOrders([]);
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, [selectedDate]);

  /* ================= STATS ================= */
  const totalRevenue = useMemo(() => orders.reduce((s, o) => s + o.totalAmount, 0), [orders]);

  /* ================= PRODUCT ANALYSIS ================= */
  const productAnalysis = useMemo(() => {
    const map = new Map<number, { name: string; quantity: number; revenue: number }>();

    orders.forEach((order) => {
      order.items.forEach((item) => {
        const current = map.get(item.itemId) ?? {
          name: item.name,
          quantity: 0,
          revenue: 0,
        };

        current.quantity += item.quantity;
        current.revenue += item.quantity * item.unitPrice;

        map.set(item.itemId, current);
      });
    });

    return Array.from(map.entries()).map(([productId, v]) => ({
      productId,
      ...v,
    }));
  }, [orders]);

  /* ================= CALCULATE TAX ================= */
  const calculateTax = (order: Order) => {
    const subtotal =
      order.totalAmount ??
      order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const taxRate = order.orderType === "EAT_IN" ? 0.1 : 0.08; // 10% for eat-in, 8% for takeaway
    const taxAmount = Math.floor(subtotal * taxRate);
    return {
      subtotal,
      taxAmount,
      total: subtotal + taxAmount,
    };
  };

  /* ================= CALENDAR NAVIGATION ================= */
  const handlePrevDay = () => {
    setSelectedDate(dayjs(selectedDate).subtract(1, "day").format("YYYY-MM-DD"));
  };

  const handleNextDay = () => {
    setSelectedDate(dayjs(selectedDate).add(1, "day").format("YYYY-MM-DD"));
  };

  const handleToday = () => {
    setSelectedDate(dayjs().format("YYYY-MM-DD"));
  };

  /* ================= PAYMENT METHOD LABELS ================= */
  const getPaymentMethodLabel = (method?: string) => {
    if (!method) return "不明";
    switch (method.toLowerCase()) {
      case "cash":
        return "現金";
      case "card":
        return "カード";
      case "qr":
        return "QRコード";
      case "credit":
        return "クレジット";
      default:
        return method;
    }
  };

  const getPaymentMethodIcon = (method?: string) => {
    if (!method) return <Wallet size={16} />;
    switch (method.toLowerCase()) {
      case "cash":
        return <Wallet size={16} />;
      case "card":
      case "credit":
        return <CreditCard size={16} />;
      default:
        return <Wallet size={16} />;
    }
  };

  /* ================= RENDER ================= */
  return (
    <div className="h-screen items-start overflow-y-auto bg-slate-50 p-6">
      {/* ===== Header ===== */}
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">売上・注文履歴</h1>
          <p className="text-sm text-slate-500">注文履歴と売上分析</p>
        </div>

        <div className="flex gap-2 rounded-lg bg-slate-200 p-1">
          <button
            onClick={() => setActiveTab("daily")}
            className={`flex items-center gap-1 rounded px-4 py-2 text-sm font-medium transition-all ${
              activeTab === "daily"
                ? "bg-white text-slate-800 shadow-sm"
                : "text-slate-600 hover:text-slate-800"
            }`}
          >
            <ListOrdered size={16} /> 注文一覧
          </button>
          <button
            onClick={() => setActiveTab("product")}
            className={`flex items-center gap-1 rounded px-4 py-2 text-sm font-medium transition-all ${
              activeTab === "product"
                ? "bg-white text-slate-800 shadow-sm"
                : "text-slate-600 hover:text-slate-800"
            }`}
          >
            <FileText size={16} /> 商品分析
          </button>
        </div>
      </div>

      {/* ===== Japanese Style Calendar ===== */}
      <div className="mb-6 rounded-xl bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="text-blue-600" size={20} />
            <span className="text-lg font-bold text-slate-800">日付選択</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevDay}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-800"
              title="前日"
            >
              <ChevronLeft size={18} />
            </button>

            <button
              onClick={handleToday}
              className="rounded-lg bg-blue-100 px-3 py-1.5 text-sm font-bold text-blue-700 hover:bg-blue-200"
            >
              今日
            </button>

            <button
              onClick={handleNextDay}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-800"
              title="翌日"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative">
            <Calendar
              className="absolute top-1/2 left-3 -translate-y-1/2 transform text-slate-400"
              size={18}
            />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 py-2.5 pr-3 pl-10 font-medium text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>

          <div className="flex flex-col">
            <div className="text-sm text-slate-500">表示日</div>
            <div className="text-lg font-bold text-slate-800">
              {dayjs(selectedDate).format("YYYY年MM月DD日")}
              <span className="ml-2 text-sm font-normal text-slate-500">
                ({dayjs(selectedDate).format("dddd")})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ===== Stats ===== */}
      <div className="mb-6 rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 p-6 text-white shadow-lg">
        <div className="flex items-center justify-between">
          <div>
            <div className="mb-1 text-sm opacity-90">総売上</div>
            <div className="text-3xl font-bold">¥{totalRevenue.toLocaleString()}</div>
            <div className="mt-2 text-sm opacity-80">{orders.length} 件の注文</div>
          </div>

          <div className="text-right">
            <div className="mb-1 text-sm opacity-90">平均売上</div>
            <div className="text-xl font-bold">
              ¥{orders.length > 0 ? Math.floor(totalRevenue / orders.length).toLocaleString() : 0}
            </div>
            <div className="mt-2 text-xs opacity-80">1注文あたり</div>
          </div>
        </div>
      </div>

      {/* ===== Content ===== */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loading message="読み込み中..." />
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
          <div className="mb-4 rounded-full bg-slate-100 p-6">
            <ListOrdered className="h-12 w-12 text-slate-300" />
          </div>
          <p className="text-lg font-medium text-slate-500">注文履歴がありません</p>
          <p className="mt-2 text-sm">選択した日付に注文はありません</p>
        </div>
      ) : (
        <>
          {/* ===== DAILY ===== */}
          {activeTab === "daily" && (
            <div className="rounded-xl bg-white shadow">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50">
                    <tr>
                      <th className="p-4 text-left font-bold text-slate-600">注文ID / 日時</th>
                      <th className="p-4 text-center font-bold text-slate-600">種類</th>
                      <th className="p-4 text-right font-bold text-slate-600">金額</th>
                      <th className="p-4 text-right font-bold text-slate-600">詳細</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((order) => (
                      <tr
                        key={order.orderId}
                        className="border-b border-slate-100 transition-colors hover:bg-slate-50"
                      >
                        {/* ORDER ID + TIME */}
                        <td className="p-4">
                          <div className="font-mono font-bold text-slate-800">
                            #{order.code || order.orderId}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {formatDateTime(order.orderTime)}
                          </div>
                        </td>

                        {/* ORDER TYPE */}
                        <td className="p-4 text-center">
                          <span
                            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                              ORDER_TYPE_LABEL[order.orderType]?.className ||
                              "bg-slate-100 text-slate-800"
                            }`}
                          >
                            {ORDER_TYPE_LABEL[order.orderType]?.label || order.orderType}
                          </span>
                        </td>

                        {/* TOTAL */}
                        <td className="p-4 text-right font-bold text-slate-800">
                          ¥{order.totalAmount.toLocaleString()}
                        </td>

                        {/* DETAIL BUTTON */}
                        <td className="p-4 text-right">
                          <button
                            onClick={() => setExpandedOrder(order)}
                            className="rounded-lg bg-blue-100 px-3 py-1.5 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-200"
                          >
                            詳細を見る
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===== PRODUCT ===== */}
          {activeTab === "product" && (
            <div className="rounded-xl bg-white shadow">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50">
                    <tr>
                      <th className="p-4 text-left font-bold text-slate-600">商品名</th>
                      <th className="p-4 text-right font-bold text-slate-600">数量</th>
                      <th className="p-4 text-right font-bold text-slate-600">売上</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productAnalysis
                      .sort((a, b) => b.revenue - a.revenue)
                      .map((p, index) => (
                        <tr
                          key={p.productId}
                          className={`border-b border-slate-100 hover:bg-slate-50 ${index === 0 ? "bg-yellow-50/30" : ""}`}
                        >
                          <td className="p-4">
                            <div className="font-medium text-slate-800">{p.name}</div>
                            <div className="text-xs text-slate-500">ID: {p.productId}</div>
                          </td>
                          <td className="p-4 text-right">
                            <span className="font-bold text-slate-800">{p.quantity}</span>
                            <span className="ml-1 text-xs text-slate-500">個</span>
                          </td>
                          <td className="p-4 text-right">
                            <div className="font-bold text-slate-800">
                              ¥{p.revenue.toLocaleString()}
                            </div>
                            {index === 0 && (
                              <div className="mt-1 text-xs font-bold text-yellow-600">
                                🏆 トップセラー
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ===== ORDER DETAIL MODAL ===== */}
      {expandedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setExpandedOrder(null)}
          />

          {/* Modal */}
          <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="border-b border-slate-200 p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">注文詳細</h2>
                  <div className="mt-1 text-sm text-slate-500">
                    {formatDateTime(expandedOrder.orderTime)}
                  </div>
                </div>
                <button
                  onClick={() => setExpandedOrder(null)}
                  className="rounded-full p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Order Info */}
              <div className="mb-6 grid grid-cols-2 gap-4">
                <div className="rounded-lg bg-slate-50 p-4">
                  <div className="text-sm text-slate-500">注文ID</div>
                  <div className="text-lg font-bold text-slate-800">
                    #{expandedOrder.code || expandedOrder.orderId}
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 p-4">
                  <div className="text-sm text-slate-500">注文種類</div>
                  <div className="font-bold text-slate-800">
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                        ORDER_TYPE_LABEL[expandedOrder.orderType]?.className ||
                        "bg-slate-100 text-slate-800"
                      }`}
                    >
                      {ORDER_TYPE_LABEL[expandedOrder.orderType]?.label || expandedOrder.orderType}
                    </span>
                  </div>
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-4">
                <div className="mb-3 text-lg font-bold text-slate-800">商品リスト</div>
                <div className="max-h-96 space-y-3 overflow-y-auto pr-2">
                  {expandedOrder.items.map((item) => (
                    <div
                      key={item.itemId}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-4"
                    >
                      <div className="flex-1">
                        <div className="text-lg font-medium text-slate-800">{item.name}</div>
                        <div className="mt-1 text-sm text-slate-500">
                          ¥{item.unitPrice.toLocaleString()} × {item.quantity}個
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold text-slate-800">
                          ¥{(item.unitPrice * item.quantity).toLocaleString()}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          単価: ¥{item.unitPrice.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Summary - HIỂN THỊ THUẾ RÕ RÀNG */}
                <div className="mt-6 space-y-3 border-t border-slate-200 pt-4">
                  {(() => {
                    const taxInfo = calculateTax(expandedOrder);
                    return (
                      <>
                        {/* Subtotal */}
                        <div className="flex justify-between text-sm">
                          <span className="flex items-center gap-1 text-slate-600">
                            <Receipt size={16} /> 小計:
                          </span>
                          <span className="font-medium">¥{taxInfo.subtotal.toLocaleString()}</span>
                        </div>

                        {/* Tax Info */}
                        <div className="flex justify-between text-sm">
                          <span className="flex items-center gap-1 text-slate-600">
                            消費税 ({expandedOrder.orderType === "EAT_IN" ? "10%" : "8%"}):
                          </span>
                          <span className="font-medium text-blue-600">
                            ¥{taxInfo.taxAmount.toLocaleString()}
                          </span>
                        </div>

                        {/* Tax Breakdown */}
                        <div className="rounded-lg bg-blue-50 p-3 text-xs">
                          <div className="mb-1 flex justify-between text-blue-700">
                            <span>税込金額</span>
                            <span className="font-bold">¥{taxInfo.total.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between text-blue-600">
                            <span>税抜金額</span>
                            <span>¥{taxInfo.subtotal.toLocaleString()}</span>
                          </div>
                          <div className="mt-1 flex justify-between text-blue-600">
                            <span>
                              消費税額 ({expandedOrder.orderType === "EAT_IN" ? "10%" : "8%"})
                            </span>
                            <span>¥{taxInfo.taxAmount.toLocaleString()}</span>
                          </div>
                        </div>

                        {/* Total */}
                        <div className="mt-2 flex items-center justify-between">
                          <div className="text-lg font-bold text-slate-800">合計金額 (税込)</div>
                          <div className="text-2xl font-bold text-blue-600">
                            ¥{taxInfo.total.toLocaleString()}
                          </div>
                        </div>
                      </>
                    );
                  })()}

                  {/* Payment Information */}
                  {(expandedOrder as any).paymentMethod && (
                    <div className="mt-3 flex items-center gap-2 rounded-lg bg-blue-50 p-3 text-sm text-slate-600">
                      {getPaymentMethodIcon((expandedOrder as any).paymentMethod)}
                      <span>
                        支払方法: {getPaymentMethodLabel((expandedOrder as any).paymentMethod)}
                      </span>
                    </div>
                  )}

                  {/* Received Amount và Change */}
                  {(expandedOrder as any).receivedAmount && (
                    <div className="mt-3 space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-600">受領金額:</span>
                        <span className="font-medium">
                          ¥{(expandedOrder as any).receivedAmount?.toLocaleString()}
                        </span>
                      </div>

                      {(expandedOrder as any).receivedAmount &&
                        expandedOrder.totalAmount &&
                        (expandedOrder as any).receivedAmount > expandedOrder.totalAmount && (
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-600">お釣り:</span>
                            <span className="font-medium text-green-600">
                              ¥
                              {(
                                (expandedOrder as any).receivedAmount - expandedOrder.totalAmount
                              ).toLocaleString()}
                            </span>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Close Button */}
            <div className="rounded-b-2xl border-t border-slate-200 bg-slate-50 p-6">
              <button
                onClick={() => setExpandedOrder(null)}
                className="w-full rounded-lg bg-blue-600 py-3 font-bold text-white transition-colors hover:bg-blue-700"
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HistoryPage;
