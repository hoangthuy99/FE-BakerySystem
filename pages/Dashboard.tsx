/**
 * @authors Huynh and Hue
 * @optimized_by Gemini (UI/UX) - Updated with Vietnam Timezone and Revenue Chart
 */

import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useStore } from "@/store/StoreContext";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  TrendingUp,
  ShoppingBag,
  AlertTriangle,
  JapaneseYen,
  Clock,
  Calendar,
  ArrowRight,
  LayoutDashboard,
  Store,
  Home,
  Loader2,
} from "lucide-react";
import { analyticsApi, orderApi } from "@/api/api";
import toast from "react-hot-toast";
import Loading from "@/components/Loading";
import { getLocalBusinessDate } from "@/utils/date";
import { formatCurrency, formatNumber } from "@/utils/format";
import dayjs from "dayjs";
import "dayjs/locale/ja";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

// Extend dayjs plugins
dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.locale("ja");

// Set múi giờ Việt Nam (GMT+7)
const VIETNAM_TIMEZONE = "Asia/Ho_Chi_Minh";

// Type Definitions
interface DashboardData {
  dailySales: number;
  orderCount: number;
  lowStockCount: number;
  hourlySales: number[]; // Mảng 24 phần tử - GIỜ UTC từ backend
  popularProducts: Array<{
    productId: number;
    productName: string;
    soldQuantity: number;
  }>;
}

interface OrderTypeData {
  eatIn: number;
  takeaway: number;
}

interface TopProduct {
  id: string;
  name: string;
  count: number;
  revenue: number;
}

// ==================== CUSTOM TOOLTIP COMPONENTS ====================
const CustomBarTooltip = ({ active, payload }: any) => {
  if (active && payload?.length) {
    const data = payload[0].payload;
    return (
      <div className="rounded-lg border border-slate-100 bg-white px-4 py-3 shadow-lg">
        <p className="text-sm font-bold text-slate-800">Khung {data.label}</p>
        <p className="mt-1 text-lg font-black text-orange-600">{formatCurrency(data.sales)}円</p>
        <div className="mt-1 flex items-center gap-2">
          <span className="text-xs text-slate-500">構成比:</span>
          <span className="text-xs font-bold text-blue-600">{data.percentage}%</span>
        </div>
      </div>
    );
  }
  return null;
};

const CustomPieTooltip = ({ active, payload, total }: any) => {
  if (active && payload?.length) {
    const data = payload[0].payload;
    const label = data.name === "EAT_IN" ? "店内" : "持ち帰り";
    const color = data.name === "EAT_IN" ? "#ea5f0c" : "#3b82f6";
    const percentage = total > 0 ? ((data.value / total) * 100).toFixed(1) : 0;

    return (
      <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-xl">
        <div className="mb-2 flex items-center gap-2">
          <div className="h-2 w-2 rounded-full" style={{ backgroundColor: color }}></div>
          <p className="text-sm font-bold text-slate-800">{label}</p>
        </div>
        <div className="flex items-baseline gap-2">
          <p className="text-2xl font-black" style={{ color }}>
            {data.value}
          </p>
          <span className="text-xs text-slate-400">件</span>
        </div>
        <div className="mt-2 flex items-center gap-1 text-xs">
          <span className="text-slate-500">構成比:</span>
          <span className="font-bold" style={{ color }}>
            {percentage}%
          </span>
        </div>
      </div>
    );
  }
  return null;
};

// ==================== TOP PRODUCTS TABLE COMPONENT ====================
const TopProductsTable = ({ products }: { products: TopProduct[] }) => {
  const maxCount = Math.max(...products.map((p) => p.count), 1);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 bg-gradient-to-r from-yellow-50 to-white px-6 py-5">
        <div className="rounded-lg bg-gradient-to-br from-yellow-500 to-yellow-600 p-2 shadow-lg shadow-yellow-200">
          <TrendingUp className="h-5 w-5 text-white" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-800"> 本日の人気商品 TOP 5</h3>
          <p className="text-xs text-slate-400">最も売れた商品ランキング</p>
        </div>
        <span className="ml-auto rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
          {dayjs().format("M/D (ddd)")}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="w-20 px-6 py-4 text-center text-xs font-bold text-slate-500">順位</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500">商品名</th>
              <th className="px-6 py-4 text-right text-xs font-bold text-slate-500">販売数</th>
              <th className="px-6 py-4 text-right text-xs font-bold text-slate-500">シェア</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {products.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-16 text-center">
                  <div className="flex flex-col items-center text-slate-400">
                    <ShoppingBag className="mb-3 h-12 w-12 opacity-30" />
                    <p className="font-medium">本日の販売データがありません</p>
                    <p className="mt-1 text-xs">商品が売れるとランキングが表示されます</p>
                  </div>
                </td>
              </tr>
            ) : (
              products.map((item, index) => {
                const percentage = maxCount > 0 ? Math.round((item.count / maxCount) * 100) : 0;
                const medals = ["1", "2", "3"];
                const medal = index < 3 ? medals[index] : `${index + 1}`;

                const bgColors = [
                  "bg-yellow-50",
                  "bg-slate-50",
                  "bg-orange-50",
                  "bg-white",
                  "bg-white",
                ];

                return (
                  <tr
                    key={item.id}
                    className={`transition-colors hover:bg-slate-50/80 ${bgColors[index]}`}
                  >
                    <td className="px-6 py-5 text-center">
                      <span className="text-2xl">{medal}</span>
                    </td>
                    <td className="px-6 py-5">
                      <div className="font-bold text-slate-800">{item.name}</div>
                      {item.revenue > 0 && (
                        <div className="mt-1 text-xs text-slate-400">
                          ¥{item.revenue.toLocaleString()}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-5 text-right">
                      <span className="text-lg font-black text-slate-800">{item.count}</span>
                      <span className="ml-1 text-xs text-slate-400">個</span>
                    </td>
                    <td className="px-6 py-5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className="w-10 text-right text-sm font-bold text-blue-600">
                          {percentage}%
                        </span>
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              index === 0
                                ? "bg-gradient-to-r from-yellow-500 to-yellow-400"
                                : index === 1
                                  ? "bg-gradient-to-r from-slate-500 to-slate-400"
                                  : index === 2
                                    ? "bg-gradient-to-r from-orange-500 to-orange-400"
                                    : "bg-gradient-to-r from-blue-500 to-blue-400"
                            }`}
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>

          {products.length > 0 && (
            <tfoot className="border-t border-slate-200 bg-slate-50">
              <tr>
                <td colSpan={2} className="px-6 py-4 text-sm font-medium text-slate-600">
                  合計販売数
                </td>
                <td className="px-6 py-4 text-right text-lg font-black text-slate-800">
                  {products.reduce((sum, p) => sum + p.count, 0).toLocaleString()}個
                </td>
                <td className="px-6 py-4 text-right text-xs text-slate-400">TOP 5合計</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};

// ==================== MAIN DASHBOARD COMPONENT ====================
const Dashboard: React.FC = () => {
  const { inventory, products } = useStore();
  const navigate = useNavigate();

  // State
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [orderTypeData, setOrderTypeData] = useState<OrderTypeData>({ eatIn: 0, takeaway: 0 });
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  // Time helpers
  const getVietnamTime = () => dayjs().tz(VIETNAM_TIMEZONE);
  const vietnamNow = getVietnamTime();
  const formattedDate = vietnamNow.format("M/D (ddd)");
  const headerDate = vietnamNow.format("M月D日 (dddd)");

  // =============================================
  // CONVERT UTC → GMT+7
  // =============================================
  const convertUTCToVietnamHourlyData = (utcHourlyData: number[]): any[] => {
    if (!utcHourlyData?.length) return [];

    const vnHourlyData = Array(24).fill(0);

    for (let utcHour = 0; utcHour < 24; utcHour++) {
      const sales = Number(utcHourlyData[utcHour] || 0);
      const vnHour = (utcHour + 7) % 24;
      vnHourlyData[vnHour] = (vnHourlyData[vnHour] || 0) + sales;
    }

    const timeSlots = [
      { label: "6-9", hours: [6, 7, 8] },
      { label: "9-12", hours: [9, 10, 11] },
      { label: "12-15", hours: [12, 13, 14] },
      { label: "15-18", hours: [15, 16, 17] },
      { label: "18-21", hours: [18, 19, 20] },
      { label: "21-24", hours: [21, 22, 23] },
    ];

    return timeSlots.map((slot) => {
      const totalSales = slot.hours.reduce((sum, hour) => sum + (vnHourlyData[hour] || 0), 0);
      return {
        name: slot.label,
        label: slot.label,
        sales: totalSales,
      };
    });
  };

  // =============================================
  // FETCH DATA
  // =============================================
  const fetchDashboardData = React.useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      setLastUpdated(getVietnamTime().format("HH:mm"));

      // 1. Fetch analytics dashboard
      try {
        const response = await analyticsApi.getDashboard();
        const data = response.data;

        console.log("📈 Dashboard data from backend:", data);

        const hourlySalesArray = Array.isArray(data.hourlySales)
          ? data.hourlySales.map((v: any) => Number(v) || 0)
          : Array(24).fill(0);

        const popularProductsArray = Array.isArray(data.popularProducts)
          ? data.popularProducts.map((p: any) => ({
              productId: Number(p.productId),
              productName: String(p.productName || ""),
              soldQuantity: Number(p.soldQuantity) || 0,
            }))
          : [];

        setDashboardData({
          dailySales: Number(data.dailySales) || 0,
          orderCount: Number(data.orderCount) || 0,
          lowStockCount: Number(data.lowStockCount) || 0,
          hourlySales: hourlySalesArray,
          popularProducts: popularProductsArray,
        });
      } catch (e) {
        console.error("Failed to fetch analytics:", e);
      }

      // 2. Fetch orders để lấy EAT_IN/TAKEAWAY và TOP PRODUCTS
      try {
        const today = getLocalBusinessDate();
        const ordersResponse = await orderApi.getOrdersByDate(today);

        let orders: any[] = [];
        if (Array.isArray(ordersResponse)) {
          orders = ordersResponse;
        } else if (ordersResponse?.data && Array.isArray(ordersResponse.data)) {
          orders = ordersResponse.data;
        }

        // Tính order types
        const eatInCount = orders.filter((o: any) => o?.orderType === "EAT_IN").length;
        const takeawayCount = orders.filter((o: any) => o?.orderType === "TAKEAWAY").length;
        setOrderTypeData({ eatIn: eatInCount, takeaway: takeawayCount });

        // Tính TOP PRODUCTS từ orders
        const productMap = new Map<number, { name: string; count: number; revenue: number }>();

        orders.forEach((order) => {
          order.items?.forEach((item: any) => {
            const current = productMap.get(item.productId) || {
              name: item.name,
              count: 0,
              revenue: 0,
            };
            current.count += item.quantity;
            current.revenue += item.quantity * item.unitPrice;
            productMap.set(item.productId, current);
          });
        });

        const productsArray = Array.from(productMap.entries()).map(([id, data]) => ({
          id: String(id),
          name: data.name,
          count: data.count,
          revenue: data.revenue,
        }));

        // Sắp xếp và lấy top 5
        const sorted = productsArray.sort((a, b) => b.count - a.count).slice(0, 5);
        setTopProducts(sorted);

        console.log("🏆 Top 5 products:", sorted);
      } catch (e) {
        console.error("Failed to fetch orders:", e);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Connection failed.";
      setError(errorMessage);
      toast.error(errorMessage);
      setDashboardData(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchDashboardData]);

  // =============================================
  // COMPUTED VALUES
  // =============================================
  const lowStockItems = useMemo(
    () =>
      inventory.filter((i) => {
        const product = products.find((p) => Number(p.productId) === Number(i.productId));
        if (product?.type === "DRINK" || product?.type === "ALCOHOL") return false;
        return Number(i.currentQuantity) <= Number(i.minThreshold);
      }),
    [inventory, products]
  );

  const dailySales = dashboardData?.dailySales || 0;
  const orderCount = dashboardData?.orderCount || 0;
  const lowStockCount = dashboardData?.lowStockCount ?? lowStockItems.length;
  const averageOrderValue = orderCount > 0 ? Math.floor(dailySales / orderCount) : 0;

  // Chart data
  const hourlyData = useMemo(() => {
    const utcData = dashboardData?.hourlySales ?? Array(24).fill(0);
    return convertUTCToVietnamHourlyData(utcData);
  }, [dashboardData?.hourlySales]);

  const totalRevenue = useMemo(
    () => hourlyData.reduce((sum, item) => sum + (Number(item.sales) || 0), 0),
    [hourlyData]
  );

  const hourlyDataWithPercentage = useMemo(
    () =>
      hourlyData.map((item) => ({
        ...item,
        percentage: totalRevenue > 0 ? Math.round((Number(item.sales) / totalRevenue) * 100) : 0,
      })),
    [hourlyData, totalRevenue]
  );

  // Order type chart data
  const typeData = useMemo(
    () => [
      { name: "EAT_IN", value: orderTypeData.eatIn, color: "#ea5f0c" },
      { name: "TAKEAWAY", value: orderTypeData.takeaway, color: "#3b82f6" },
    ],
    [orderTypeData]
  );

  // =============================================
  // RENDER
  // =============================================
  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="relative mx-auto mb-4">
            <div className="absolute inset-0 animate-ping rounded-full bg-orange-200 opacity-75"></div>
            <div className="relative rounded-full bg-gradient-to-br from-orange-500 to-orange-600 p-3">
              <Loader2 className="h-6 w-6 animate-spin text-white" />
            </div>
          </div>
          <p className="text-sm font-bold text-slate-700">データを読み込み中...</p>
          <p className="mt-2 text-xs text-slate-400">
            {getVietnamTime().format("HH:mm:ss")} (GMT+7)
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-slate-50/50 p-6 font-sans text-slate-800">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 p-2 shadow-lg shadow-orange-200">
              <LayoutDashboard className="h-6 w-6 text-white" />
            </div>
            <h1 className="text-3xl font-black tracking-tight text-slate-800">ダッシュボード</h1>
          </div>
          <div className="mt-2 flex items-center gap-2 pl-1">
            <p className="text-sm font-medium text-slate-500">{headerDate}</p>
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700">
              GMT+7
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-2 shadow-sm">
            <Clock className="h-4 w-4 text-slate-400" />
            <span className="text-sm font-bold text-slate-600">{lastUpdated}</span>
            <span className="text-[10px] text-slate-400">GMT+7</span>
          </div>
          <button
            onClick={fetchDashboardData}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-orange-500 px-4 py-2 text-sm font-bold text-white shadow-md transition-all hover:shadow-lg"
          >
            <Loader2 className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            更新
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex h-96 items-center justify-center">
          <div className="text-center">
            <AlertTriangle className="mx-auto mb-4 h-12 w-12 text-red-500" />
            <p className="text-lg font-bold text-slate-700">エラーが発生しました</p>
            <p className="mt-2 text-sm text-slate-500">{error}</p>
            <button
              onClick={fetchDashboardData}
              className="mt-6 rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-orange-700"
            >
              再試行
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {/* Sales Card */}
            <div
              onClick={() => navigate("/history")}
              className="group relative cursor-pointer overflow-hidden rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                    本日の売上
                  </p>
                  <p className="mt-2 text-3xl font-black tracking-tight text-slate-800 transition-colors group-hover:text-orange-600">
                    ¥{dailySales.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl bg-orange-50 p-3 text-orange-600 transition-colors group-hover:bg-orange-100">
                  <JapaneseYen className="h-6 w-6" />
                </div>
              </div>
              <div className="mt-4 flex items-center text-xs font-bold text-orange-600 opacity-0 transition-opacity group-hover:opacity-100">
                詳細を見る <ArrowRight className="ml-1 h-3 w-3" />
              </div>
            </div>

            {/* Orders Card */}
            <div
              onClick={() => navigate("/history")}
              className="group relative cursor-pointer overflow-hidden rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                    注文件数
                  </p>
                  <p className="mt-2 text-3xl font-black tracking-tight text-slate-800 transition-colors group-hover:text-blue-600">
                    {orderCount} <span className="text-lg font-bold text-slate-400">件</span>
                  </p>
                </div>
                <div className="rounded-2xl bg-blue-50 p-3 text-blue-600 transition-colors group-hover:bg-blue-100">
                  <ShoppingBag className="h-6 w-6" />
                </div>
              </div>
              <div className="mt-4 flex items-center text-xs font-bold text-blue-600 opacity-0 transition-opacity group-hover:opacity-100">
                履歴を確認 <ArrowRight className="ml-1 h-3 w-3" />
              </div>
            </div>

            {/* Average Price Card */}
            <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                    平均客単価
                  </p>
                  <p className="mt-2 text-3xl font-black tracking-tight text-slate-800">
                    ¥{averageOrderValue.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl bg-green-50 p-3 text-green-600">
                  <TrendingUp className="h-6 w-6" />
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-400">総売上 ÷ 注文件数</p>
            </div>

            {/* Stock Alert Card */}
            <div
              onClick={() => navigate("/inventory")}
              className="group relative cursor-pointer overflow-hidden rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                    在庫アラート
                  </p>
                  <p
                    className={`mt-2 text-3xl font-black tracking-tight ${lowStockCount > 0 ? "text-red-600" : "text-slate-800"}`}
                  >
                    {lowStockCount} <span className="text-lg font-bold text-slate-400">商品</span>
                  </p>
                </div>
                <div
                  className={`rounded-2xl p-3 ${lowStockCount > 0 ? "animate-pulse bg-red-50 text-red-600" : "bg-slate-50 text-slate-400"}`}
                >
                  <AlertTriangle className="h-6 w-6" />
                </div>
              </div>
              {lowStockCount > 0 && (
                <div className="mt-4 flex items-center text-xs font-bold text-red-600 opacity-0 transition-opacity group-hover:opacity-100">
                  在庫を確認 <ArrowRight className="ml-1 h-3 w-3" />
                </div>
              )}
            </div>
          </div>

          {/* Charts Section */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Bar Chart - Hourly Revenue */}
            <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="rounded-lg bg-purple-50 p-1.5">
                    <Clock className="h-4 w-4 text-purple-500" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-700">時間別売上</h3>
                    <p className="mt-0.5 text-[10px] text-slate-400">Giờ Việt Nam (GMT+7)</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    総売上: {formatCurrency(totalRevenue)}円
                  </span>
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] text-blue-600">
                    {formattedDate}
                  </span>
                </div>
              </div>

              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={hourlyDataWithPercentage}
                    margin={{ top: 30, right: 20, left: 0, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="name"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "#64748b" }}
                      dy={10}
                    />
                    <YAxis
                      yAxisId="left"
                      orientation="left"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${v}%`}
                      domain={[0, 100]}
                      tick={{ fill: "#64748b" }}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) =>
                        `¥${Math.round((v / 100) * totalRevenue).toLocaleString()}`
                      }
                      domain={[0, 100]}
                      tick={{ fill: "#64748b" }}
                    />
                    <Tooltip content={<CustomBarTooltip />} />
                    <Bar yAxisId="left" dataKey="percentage" radius={[6, 6, 0, 0]} barSize={32}>
                      {hourlyDataWithPercentage.map((entry, i) => (
                        <Cell
                          key={i}
                          fill={
                            entry.percentage >= 50
                              ? "#ea580c"
                              : entry.percentage >= 30
                                ? "#f97316"
                                : entry.percentage >= 20
                                  ? "#3b82f6"
                                  : entry.percentage >= 10
                                    ? "#60a5fa"
                                    : entry.percentage >= 5
                                      ? "#93c5fd"
                                      : "#94a3b8"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Legend & Timezone Info */}
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 text-[10px]">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-3 w-3 rounded-full bg-[#ea580c]" />
                    50%+
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-3 w-3 rounded-full bg-[#f97316]" />
                    30-49%
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-3 w-3 rounded-full bg-[#3b82f6]" />
                    20-29%
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-3 w-3 rounded-full bg-[#60a5fa]" />
                    10-19%
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-3 w-3 rounded-full bg-[#93c5fd]" />
                    5-9%
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-3 w-3 rounded-full bg-[#94a3b8]" />
                    &lt;5%
                  </span>
                </div>
                <div className="ml-auto flex items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs">UTC+0</span>
                  <ArrowRight className="h-2.5 w-2.5" />
                  <span className="rounded bg-orange-100 px-2 py-0.5 font-mono text-xs text-orange-700">
                    GMT+7
                  </span>
                </div>
              </div>
            </div>

            {/* Pie Chart - Order Types */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 p-2.5 shadow-lg shadow-blue-200">
                    <ShoppingBag className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">注文種別</h3>
                    <p className="text-xs font-medium text-slate-400">イートイン / テイクアウト</p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-500">
                  {formattedDate}
                </span>
              </div>

              {orderTypeData.eatIn === 0 && orderTypeData.takeaway === 0 ? (
                <div className="flex h-[350px] w-full flex-col items-center justify-center">
                  <div className="mb-4 rounded-full bg-slate-100 p-6">
                    <ShoppingBag className="h-12 w-12 text-slate-400" />
                  </div>
                  <p className="text-sm font-bold text-slate-500">注文データがありません</p>
                  <p className="mt-1 text-xs text-slate-400">本日の注文がまだありません</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-6 md:flex-row">
                  {/* Pie Chart */}
                  <div className="relative h-[200px] w-[200px] flex-shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={typeData.filter((item) => item.value > 0)}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={2}
                          dataKey="value"
                          isAnimationActive={true}
                        >
                          {typeData
                            .filter((item) => item.value > 0)
                            .map((entry, i) => (
                              <Cell key={i} fill={entry.color} strokeWidth={0} />
                            ))}
                        </Pie>
                        <Tooltip
                          content={<CustomPieTooltip total={orderCount} />}
                          wrapperStyle={{ outline: "none" }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl font-black text-slate-800">{orderCount}</span>
                      <span className="text-xs text-slate-400">総数</span>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="w-full flex-1 space-y-4">
                    {/* EAT_IN Card */}
                    <div className="rounded-xl border border-orange-100 bg-gradient-to-br from-orange-50 to-white p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 shadow-md shadow-orange-200">
                            <Store className="h-5 w-5 text-white" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-800">店内</span>
                              <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-medium text-orange-600">
                                EAT_IN
                              </span>
                            </div>
                            <div className="mt-1 flex items-baseline gap-1">
                              <span className="text-2xl font-black text-orange-600">
                                {orderTypeData.eatIn}
                              </span>
                              <span className="text-xs text-slate-400">件</span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-bold text-orange-600">
                            {orderCount > 0
                              ? ((orderTypeData.eatIn / orderCount) * 100).toFixed(1)
                              : 0}
                            %
                          </div>
                          <div className="mt-1 h-1.5 w-16 overflow-hidden rounded-full bg-orange-100">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-orange-500 to-orange-400"
                              style={{
                                width: `${orderCount > 0 ? (orderTypeData.eatIn / orderCount) * 100 : 0}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* TAKEAWAY Card */}
                    <div className="rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 shadow-md shadow-blue-200">
                            <Home className="h-5 w-5 text-white" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-800">持ち帰り</span>
                              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-600">
                                TAKEAWAY
                              </span>
                            </div>
                            <div className="mt-1 flex items-baseline gap-1">
                              <span className="text-2xl font-black text-blue-600">
                                {orderTypeData.takeaway}
                              </span>
                              <span className="text-xs text-slate-400">件</span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-bold text-blue-600">
                            {orderCount > 0
                              ? ((orderTypeData.takeaway / orderCount) * 100).toFixed(1)
                              : 0}
                            %
                          </div>
                          <div className="mt-1 h-1.5 w-16 overflow-hidden rounded-full bg-blue-100">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-400"
                              style={{
                                width: `${orderCount > 0 ? (orderTypeData.takeaway / orderCount) * 100 : 0}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Top Products Table */}
          <TopProductsTable products={topProducts} />
        </div>
      )}
    </div>
  );
};

export default Dashboard;
