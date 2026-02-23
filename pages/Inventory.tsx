import React, { useMemo, useState, useEffect, useCallback } from "react";
import { useStore } from "@/store/StoreContext";
import { useNavigate } from "react-router-dom";
import {
  X,
  Factory,
  AlertTriangle,
  TrendingDown,
  RefreshCw,
  Zap,
  Clock,
  CheckCircle2,
  PackageCheck,
  Loader2,
  ArrowRight,
  Search,
  Filter,
  Calendar,
  Box,
  AlertCircle,
  ChevronRight,
  Edit,
  Save,
} from "lucide-react";
import { factoryRequestApi, inventoryApi, categoryApi, IMAGE_BASE_URL } from "@/api/api";
import { Category, Inventory, Product } from "@/types";
import toast from "react-hot-toast";
import Loading from "@/components/Loading";
import { formatDateTime, getLocalBusinessDate, dateHelper } from "@/utils/date";
import dayjs from "dayjs";

// --- Type Definitions ---
interface FactoryRequest {
  request_id: string;
  product_id: string;
  product_name: string;
  request_quantity: number;
  delivered_quantity: number;
  created_at: string;
  eta_at: string;
  note?: string;
  status: "PENDING" | "PARTIAL" | "DELIVERED" | "CANCELLED";
  business_date: string;
}

export interface InventoryItem {
  productId: number;
  name: string;
  imageUrl: string;
  stock: number;
  threshold: number;
  lastUpdated: string;
}

interface AutoOrderCheckResult {
  productId: number;
  productName: string;
  currentStock: number;
  reorderPoint: number;
  shouldOrder: boolean;
  suggestedQuantity: number;
  skip_reason?: string;
}

// --- UTILITY FUNCTIONS ---
const addMinutes = (date: Date | string, minutes: number) =>
  dateHelper(date).add(minutes, "minute").toDate();

const getCurrentBusinessDate = () => getLocalBusinessDate();

const hasResetTodayInventory = (): boolean => {
  const today = getLocalBusinessDate();
  const lastReset = localStorage.getItem("lastInventoryReset");
  return lastReset === today;
};

const markInventoryResetDone = () => {
  localStorage.setItem("lastInventoryReset", getLocalBusinessDate());
};

const updateThreshold = async (productId: number, newThreshold: number) => {
  try {
    // 1. Lấy inventoryId từ productId
    const inventoryResponse = await inventoryApi.getInventory();
    const inventoryItem = inventoryResponse.data.find((item: any) => item.productId === productId);

    if (!inventoryItem) {
      throw new Error(`Không tìm thấy inventory cho productId: ${productId}`);
    }

    // 2. Gọi API updateThreshold đúng cách
    const response = await inventoryApi.updateThreshold(
      inventoryItem.inventoryId, // inventoryId thay vì productId
      newThreshold, // reorderPoint
      inventoryItem.startOfDayQuantity || 0 // start_of_day_quantity
    );

    return response.data;
  } catch (error) {
    console.error("Error updating threshold:", error);
    throw error;
  }
};

// --- COMPONENTS ---

// Progress Bar Component
const ProgressBar: React.FC<{ value: number; max: number; colorClass?: string }> = ({
  value,
  max,
  colorClass = "bg-blue-500",
}) => {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div
        className={`h-full transition-all duration-500 ease-out ${colorClass}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
};

// Confirm Dialog Component
const ConfirmDialog: React.FC<{
  open: boolean;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, message, onConfirm, onCancel }) => {
  if (!open) return null;
  return (
    <div className="animate-in fade-in fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm transition-all duration-200">
      <div className="animate-in zoom-in-95 w-full max-w-sm scale-100 transform rounded-2xl bg-white p-6 shadow-2xl transition-all">
        <div className="mb-4 flex justify-center">
          <div className="rounded-full bg-orange-50 p-3">
            <AlertTriangle className="h-8 w-8 text-orange-600" />
          </div>
        </div>
        <div className="mb-8 text-center text-lg font-bold text-slate-800">{message}</div>
        <div className="flex gap-3">
          <button
            className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 font-bold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-800"
            onClick={onCancel}
          >
            いいえ
          </button>
          <button
            className="flex-1 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white shadow-lg shadow-orange-200 transition-all hover:-translate-y-0.5 hover:bg-orange-700 hover:shadow-orange-300"
            onClick={onConfirm}
          >
            はい
          </button>
        </div>
      </div>
    </div>
  );
};

// Editable Threshold Component
const EditableThreshold: React.FC<{
  productId: number;
  currentThreshold: number;
  onThresholdChange: (productId: number, newThreshold: number) => Promise<boolean>;
}> = ({ productId, currentThreshold, onThresholdChange }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [threshold, setThreshold] = useState<string>(currentThreshold.toString());
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    const newThreshold = threshold === "" ? 0 : Number(threshold);

    if (newThreshold === currentThreshold) {
      setIsEditing(false);
      return;
    }

    if (newThreshold < 0) {
      toast.error("基準値は0以上である必要があります");
      return;
    }

    try {
      setIsSaving(true);
      await onThresholdChange(productId, newThreshold);
      setIsEditing(false);
      toast.success("基準値を更新しました");
    } catch {
      toast.error("基準値の更新に失敗しました");
      setThreshold(currentThreshold.toString());
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setThreshold(currentThreshold.toString());
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleSave();
    } else if (e.key === "Escape") {
      handleCancel();
    }
  };

  return (
    <div className="relative">
      {isEditing ? (
        <div className="flex items-center gap-2">
          <input
            type="number"
            value={threshold}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "" || /^[0-9]+$/.test(val)) {
                setThreshold(val);
              }
            }}
            onKeyDown={handleKeyDown}
            className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-sm font-bold text-slate-800 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 focus:outline-none"
            min="0"
            step="1"
            autoFocus
          />
          <div className="flex gap-1">
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="rounded p-1 text-green-600 hover:bg-green-50 disabled:opacity-50"
              title="保存"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              onClick={handleCancel}
              className="rounded p-1 text-red-600 hover:bg-red-50"
              title="キャンセル"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-800">{currentThreshold}</span>
          <button
            onClick={() => setIsEditing(true)}
            className="rounded p-1 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-slate-100 hover:text-slate-600"
            title="基準値を編集"
          >
            <Edit className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

// Request Factory Modal Component
const RequestFactoryModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  target: { productName: string; currentStock: number; threshold: number } | null;
  qty: number;
  eta: string;
  note: string;
  onQtyChange: (qty: number) => void;
  onEtaChange: (eta: string) => void;
  onNoteChange: (note: string) => void;
  onSubmit: () => void;
}> = ({
  isOpen,
  onClose,
  target,
  qty,
  eta,
  note,
  onQtyChange,
  onEtaChange,
  onNoteChange,
  onSubmit,
}) => {
  if (!isOpen || !target) return null;

  return (
    <div className="animate-in fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm transition-all">
      <div className="animate-in zoom-in-95 w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <div>
            <div className="text-xl font-black text-slate-800">工場へ発注依頼</div>
            <div className="mt-1 text-xs font-bold text-slate-500">
              必要な数量を入力してください
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full bg-slate-100 p-2 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          <div className="mb-6 flex items-center gap-4 rounded-xl border border-orange-100 bg-orange-50 p-4">
            <div className="rounded-full bg-white p-2 shadow-sm">
              <Factory className="h-6 w-6 text-orange-600" />
            </div>
            <div>
              <div className="text-xs font-bold text-orange-800/70 uppercase">対象商品</div>
              <div className="text-lg font-black text-slate-900">{target.productName}</div>
            </div>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-4">
            <div className="space-y-1 rounded-xl border border-slate-100 bg-slate-50 p-3">
              <label className="text-[10px] font-bold text-slate-400 uppercase">現在在庫</label>
              <div className="text-2xl font-black text-slate-800">
                {Number(target.currentStock) || 0}
              </div>
            </div>
            <div className="space-y-1 rounded-xl border border-slate-100 bg-slate-50 p-3">
              <label className="text-[10px] font-bold text-slate-400 uppercase">基準値 (Min)</label>
              <div className="text-2xl font-black text-slate-400">
                {Number(target.threshold) || 0}
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <label className="mb-1.5 block text-sm font-bold text-slate-700">依頼数量</label>
              <div className="relative">
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => onQtyChange(Number(e.target.value) || 1)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-lg font-bold text-slate-800 transition-all outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                />
                <span className="absolute top-1/2 right-4 -translate-y-1/2 font-bold text-slate-400">
                  個
                </span>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold text-slate-700">到着予定日時</label>
              <input
                type="datetime-local"
                value={eta}
                onChange={(e) => onEtaChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 transition-all outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold text-slate-700">
                メモ <span className="font-normal text-slate-400">(任意)</span>
              </label>
              <textarea
                value={note}
                onChange={(e) => onNoteChange(e.target.value)}
                className="w-full resize-none rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 transition-all outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                rows={2}
                placeholder="例）急ぎでお願いします"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-100"
          >
            キャンセル
          </button>
          <button
            onClick={onSubmit}
            className="rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-orange-200 transition-all hover:-translate-y-0.5 hover:bg-orange-700 hover:shadow-orange-300"
          >
            依頼を送信
          </button>
        </div>
      </div>
    </div>
  );
};

// Inventory Table Component
const InventoryTable: React.FC<{
  data: InventoryItem[];
  factoryRequests: FactoryRequest[];
  onOpenRequestModal: (
    productId: string,
    productName: string,
    stock: number,
    threshold: number
  ) => void;
  handleResetDailyInventory: () => void;
  isResetting: boolean;
  handleAutoOrderCheck: () => void;
  isAutoOrdering: boolean;
  onThresholdChange: (productId: number, newThreshold: number) => Promise<boolean>;
}> = ({
  data,
  factoryRequests,
  onOpenRequestModal,
  handleResetDailyInventory,
  isResetting,
  handleAutoOrderCheck,
  isAutoOrdering,
  onThresholdChange,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const navigate = useNavigate();
  const filteredData = useMemo(() => {
    if (!searchTerm) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter((item) => item.name.toLowerCase().includes(lower));
  }, [data, searchTerm]);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-100 bg-white px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-orange-100 p-2">
            <Box className="h-5 w-5 text-orange-600" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">在庫一覧</h2>
            <p className="text-xs font-medium text-slate-400">{data.length} アイテム</p>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-end gap-3">
          {/* Search Box */}
          <div className="group relative w-full max-w-xs">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-orange-500" />
            <input
              type="text"
              placeholder="商品名を検索..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-4 pl-9 text-sm font-bold text-slate-700 transition-all outline-none focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-100"
            />
          </div>

          <div className="mx-1 hidden h-8 w-px bg-slate-200 sm:block"></div>

          <button
            onClick={handleResetDailyInventory}
            disabled={isResetting}
            className={`flex items-center rounded-xl border px-4 py-2.5 text-xs font-bold transition-all ${
              isResetting
                ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                : "border-slate-200 bg-white text-slate-600 hover:border-orange-200 hover:bg-slate-50 hover:text-orange-600"
            }`}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${isResetting ? "animate-spin" : ""}`} />
            {isResetting ? "処理中..." : "在庫リセット"}
          </button>
        </div>
      </div>

      {/* Data Table */}
      <div className="custom-scrollbar relative flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50/95 shadow-sm backdrop-blur-sm">
            <tr>
              <th className="w-16 px-6 py-4 text-xs font-bold tracking-wider text-slate-400 uppercase">
                No.
              </th>
              <th className="px-6 py-4 text-xs font-bold tracking-wider text-slate-400 uppercase">
                商品情報
              </th>
              <th className="w-56 px-6 py-4 text-center text-xs font-bold tracking-wider text-slate-400 uppercase">
                在庫状況
              </th>
              <th className="w-40 px-6 py-4 text-center text-xs font-bold tracking-wider text-slate-400 uppercase">
                基準値
              </th>
              <th className="hidden w-40 px-6 py-4 text-center text-xs font-bold tracking-wider text-slate-400 uppercase md:table-cell">
                更新日時
              </th>
              <th className="w-32 px-6 py-4 text-center text-xs font-bold tracking-wider text-slate-400 uppercase">
                アクション
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filteredData.map((item, index) => {
              const stock = Number(item.stock) || 0;
              const threshold = Number(item.threshold) || 0;
              const isLow = stock <= threshold;
              const stockPercent = threshold > 0 ? (stock / (threshold * 2)) * 100 : 100;
              const barColor = isLow
                ? "bg-red-500"
                : stockPercent < 50
                  ? "bg-yellow-500"
                  : "bg-green-500";
              const hasActiveReq = factoryRequests.some(
                (r) => r.product_id === item.productId.toString() && r.status === "PENDING"
              );
              const disabledBtn = !isLow;

              return (
                <tr
                  key={item.productId}
                  className={`group transition-all duration-200 hover:bg-slate-50 ${isLow ? "bg-red-50/40" : ""}`}
                >
                  <td className="px-6 py-4 text-center font-mono text-xs font-bold text-slate-400">
                    {index + 1}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-4">
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all group-hover:shadow-md">
                        <img
                          src={`${IMAGE_BASE_URL}/${item.imageUrl}`}
                          alt={item.name}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src =
                              "https://via.placeholder.com/100?text=No+Image";
                          }}
                        />
                      </div>
                      <div>
                        <div className="mt-1 text-xs font-bold text-black">{item.name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="flex items-baseline gap-1">
                        <span
                          className={`text-xl font-black tabular-nums ${isLow ? "text-red-600" : "text-slate-800"}`}
                        >
                          {stock}
                        </span>
                        <span className="text-xs font-bold text-slate-400">個</span>
                      </div>
                      <div className="w-32">
                        <ProgressBar value={stock} max={threshold * 2.5} colorClass={barColor} />
                      </div>
                      {isLow && (
                        <span className="inline-flex animate-pulse items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-600">
                          <TrendingDown className="h-3 w-3" />
                          不足
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex flex-col items-center justify-center">
                      <EditableThreshold
                        productId={item.productId}
                        currentThreshold={threshold}
                        onThresholdChange={onThresholdChange}
                      />
                      <div className="mt-1 text-xs text-slate-500">
                        {isLow ? (
                          <span className="text-red-500">{threshold - stock}個不足</span>
                        ) : (
                          <span className="text-green-500">{stock - threshold}個余裕</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-6 py-4 text-center font-mono text-xs font-medium text-slate-500 md:table-cell">
                    {item.lastUpdated ? formatDateTime(item.lastUpdated, "MM/DD HH:mm") : "—"}
                  </td>
                  <td className="px-6 py-4 text-center">
                    <button
                      disabled={disabledBtn}
                      onClick={() => {
                        if (hasActiveReq) {
                          navigate("/factory-requests");
                          return;
                        }

                        onOpenRequestModal(item.productId.toString(), item.name, stock, threshold);
                      }}
                      className={`inline-flex h-10 w-full min-w-[90px] items-center justify-center rounded-xl px-3 text-xs font-bold transition-all duration-200 ${
                        !disabledBtn
                          ? "bg-orange-600 text-white shadow-md shadow-orange-200 hover:-translate-y-0.5 hover:bg-orange-700 hover:shadow-lg hover:shadow-orange-300"
                          : "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400"
                      }`}
                    >
                      {hasActiveReq ? (
                        <>
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-orange-500" />
                          依頼中
                        </>
                      ) : isLow ? (
                        <>
                          <Factory className="mr-1.5 h-3.5 w-3.5" />
                          発注
                        </>
                      ) : (
                        "十分"
                      )}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filteredData.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <div className="mb-3 rounded-full bg-slate-100 p-4">
              <Search className="h-8 w-8 opacity-40" />
            </div>
            <p className="font-bold">商品が見つかりません</p>
          </div>
        )}
      </div>
    </div>
  );
};

// --- MAIN COMPONENT ---
const InventoryPage: React.FC = () => {
  const { products, inventory, updateInventory } = useStore();
  const [factoryRequests, setFactoryRequests] = useState<FactoryRequest[]>([]);
  console.log("Factory requests in state:", factoryRequests);
  console.log(
    "Requests with status PENDING:",
    factoryRequests.filter((r) => r.status === "PENDING")
  );
  const [isLoadingFactoryRequests, setIsLoadingFactoryRequests] = useState<boolean>(true);
  const [businessDate, setBusinessDate] = useState<string>(getCurrentBusinessDate());
  const [isResetDone, setIsResetDone] = useState<boolean>(hasResetTodayInventory());
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [isAutoOrdering, setIsAutoOrdering] = useState<boolean>(false);
  const [categories, setCategories] = useState<Category[]>([]); // ĐÃ DI CHUYỂN VÀO ĐÂY

  // Thêm state để lưu inventory từ API
  const [apiInventory, setApiInventory] = useState<InventoryItem[]>([]);
  const [isLoadingInventory, setIsLoadingInventory] = useState<boolean>(true);

  // Modal states
  const [requestModal, setRequestModal] = useState({
    isOpen: false,
    target: null as {
      productId: string;
      productName: string;
      currentStock: number;
      threshold: number;
    } | null,
    qty: 1,
    note: "",
    eta: addMinutes(new Date(), 5).toISOString().slice(0, 16),
  });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmResetAgain, setConfirmResetAgain] = useState(false);

  const AUTO_ORDER_CONFIG = {
    DEFAULT_START_QUANTITY: 20,
  };

  // --- Effects ---
  useEffect(() => {
    const fetchCats = async () => {
      try {
        const response = await categoryApi.getCategories();
        setCategories(response.data || []);
      } catch (e) {
        console.error("Error fetching categories:", e);
      }
    };
    fetchCats();
  }, []);

  useEffect(() => {
    const fetchFactoryRequests = async () => {
      try {
        setIsLoadingFactoryRequests(true);
        const response = await factoryRequestApi.getFactoryRequests();
        const requests = response.data || [];

        const mappedRequests: FactoryRequest[] = requests.map((req: any) => ({
          request_id: req.request_id?.toString() || "",
          product_id: req.product_id?.toString() || "",
          product_name: req.product_name || "Unknown Product",
          request_quantity: Number(req.request_quantity) || 0,
          delivered_quantity: Number(req.delivered_quantity) || 0,
          created_at: req.created_at || new Date().toISOString(),
          eta_at: req.eta_at || new Date().toISOString(),
          note: req.note,
          status: (req.status || "PENDING") as FactoryRequest["status"],
          business_date: req.business_date || getLocalBusinessDate(),
        }));

        setFactoryRequests(mappedRequests);
      } catch (error) {
        setFactoryRequests([]);
      } finally {
        setIsLoadingFactoryRequests(false);
      }
    };
    fetchFactoryRequests();
  }, []);

  // THÊM: Fetch inventory từ API
  useEffect(() => {
    const fetchInventoryFromAPI = async () => {
      try {
        setIsLoadingInventory(true);

        const response = await inventoryApi.getInventory();

        if (Array.isArray(response.data)) {
          const inventoryItems: InventoryItem[] = response.data.map((item: any) => ({
            productId: Number(item.productId),
            name: item.productName || "無名",
            imageUrl: item.imageUrl || "",
            stock: Number(item.currentQuantity) || 0,
            threshold: Number(item.minThreshold) || 0,
            lastUpdated: item.lastUpdated || new Date().toISOString(),
          }));

          setApiInventory(inventoryItems);
        } else {
          setApiInventory([]);
        }
      } catch (error) {
        toast.error("在庫データの取得に失敗しました");
        setApiInventory([]);
      } finally {
        setIsLoadingInventory(false);
      }
    };

    fetchInventoryFromAPI();
  }, []);

  // --- Memos ---
  // Sử dụng apiInventory thay vì mergedData từ store
  const mergedData = useMemo(() => {
    // Ưu tiên sử dụng dữ liệu từ API trước
    if (apiInventory.length > 0) {
      return apiInventory.sort((a, b) => a.stock - b.stock);
    }

    // Fallback: sử dụng dữ liệu từ store nếu API không có
    const inventoryItems: InventoryItem[] = [];

    products.forEach((product) => {
      const inv = inventory.find((i) => i.productId === product.productId);
      if (inv) {
        inventoryItems.push({
          productId: product.productId,
          name: product.name,
          imageUrl: product.imageUrl,
          stock: inv.currentQuantity,
          threshold: inv.minThreshold,
          lastUpdated: inv.lastUpdated,
        });
      }
    });

    return inventoryItems.sort((a, b) => a.stock - b.stock);
  }, [apiInventory, products, inventory]);

  // --- Handlers ---
  const openRequestModal = useCallback(
    async (productId: string, productName: string, stock: number, threshold: number) => {
      // Fetch lại requests mới nhất từ API
      try {
        const response = await factoryRequestApi.getFactoryRequests();
        const requests = response.data || [];

        // Mapping dữ liệu từ API sang FactoryRequest type
        const mappedRequests: FactoryRequest[] = requests.map((req: any) => ({
          request_id: req.request_id?.toString() || "",
          product_id: req.product_id?.toString() || "",
          product_name: req.product_name || "Unknown Product",
          request_quantity: Number(req.request_quantity) || 0,
          delivered_quantity: Number(req.delivered_quantity) || 0,
          created_at: req.created_at || new Date().toISOString(),
          eta_at: req.eta_at || new Date().toISOString(),
          note: req.note,
          status: (req.status || "PENDING") as FactoryRequest["status"],
          business_date: req.business_date || getLocalBusinessDate(),
        }));

        // Cập nhật state với dữ liệu mới nhất từ server
        setFactoryRequests(mappedRequests);

        // Kiểm tra xem sản phẩm này đã có request active chưa
        const hasActive = mappedRequests.some(
          (r) => r.product_id === productId && r.status !== "CANCELLED" && r.status !== "DELIVERED"
        );

        if (hasActive) {
          toast.error("同じ商品への依頼が既に存在します。");
          return;
        }

        // Nếu không có request active, mở modal với dữ liệu đã được tính toán
        try {
          // Tính số lượng đề xuất (có thể gọi API để lấy số lượng đề xuất)
          const recommended = Math.max(10, threshold - stock + 10);

          // Mở modal với thông tin sản phẩm
          setRequestModal({
            isOpen: true,
            target: {
              productId,
              productName,
              currentStock: stock,
              threshold,
            },
            qty: recommended,
            note: "",
            eta: addMinutes(new Date(), 5).toISOString().slice(0, 16),
          });
        } catch (error) {
          console.error("Failed to get suggested quantity", error);
          toast.error("推奨数量の取得に失敗しました。");

          // Vẫn mở modal với số lượng mặc định
          setRequestModal({
            isOpen: true,
            target: {
              productId,
              productName,
              currentStock: stock,
              threshold,
            },
            qty: 10, // Số lượng mặc định
            note: "",
            eta: addMinutes(new Date(), 5).toISOString().slice(0, 16),
          });
        }
      } catch (error) {
        console.error("Failed to fetch requests", error);
        toast.error("依頼情報の取得に失敗しました。");

        // Trong trường hợp lỗi, vẫn cho phép mở modal với cảnh báo
        setRequestModal({
          isOpen: true,
          target: {
            productId,
            productName,
            currentStock: stock,
            threshold,
          },
          qty: Math.max(10, threshold - stock + 10),
          note: "",
          eta: addMinutes(new Date(), 5).toISOString().slice(0, 16),
        });

        // Hiển thị cảnh báo nhưng vẫn cho phép tạo request
        toast.warning("依頼情報が確認できません。重複に注意してください。");
      }
    },
    [] // dependencies
  );

  const handleCreateFactoryRequest = async () => {
    if (!requestModal.target) return;

    const hasActive = factoryRequests.some(
      (r) =>
        r.product_id === requestModal.target!.productId &&
        r.status !== "CANCELLED" &&
        r.status !== "DELIVERED"
    );

    if (hasActive) {
      toast.error("同じ商品への依頼が既に存在します。");
      return;
    }

    try {
      const { target, qty, eta, note } = requestModal;
      console.log("Sending factory request quantity:", qty);

      let etaIso = eta.includes(":") && eta.split(":").length === 2 ? `${eta}:00` : eta;

      const response = await factoryRequestApi.createFactoryRequest({
        productId: Number(target.productId),
        quantity: qty,
        etaAt: etaIso,
      });

      const newReq: FactoryRequest = {
        request_id: response.data.request_id?.toString() || "",
        product_id: target.productId,
        product_name: target.productName,
        request_quantity: qty,
        delivered_quantity: 0,
        created_at: new Date().toISOString(),
        eta_at: etaIso,
        note: note?.trim() || undefined,
        status: "PENDING",
        business_date: getLocalBusinessDate(),
      };

      setFactoryRequests((prev) => [newReq, ...prev]);
      setRequestModal((prev) => ({ ...prev, isOpen: false }));
      toast.success("工場への依頼を作成しました");
    } catch (error) {
      console.error("Error creating factory request:", error);
      toast.error("作成に失敗しました。");
    }
  };

  const handleResetDailyInventory = () => setConfirmOpen(true);

  const resetLogic = async (isRetry = false) => {
    if (isResetDone && !isRetry) {
      setConfirmResetAgain(true);
      setConfirmOpen(false);
      return;
    }

    setConfirmOpen(false);
    setConfirmResetAgain(false);
    setIsResetting(true);

    try {
      // 1. Gọi API reset - KHÔNG truyền tham số
      await inventoryApi.resetDailyInventory();

      // 2. Lấy danh sách sản phẩm cần reset (chỉ để update UI)
      const foodIds = products
        .filter((p) => p.type !== "DRINK" && p.type !== "ALCOHOL")
        .map((p) => p.productId);

      // 3. Refresh inventory từ API để lấy dữ liệu mới nhất
      const inventoryResponse = await inventoryApi.getInventory();
      if (Array.isArray(inventoryResponse.data)) {
        const inventoryItems: InventoryItem[] = inventoryResponse.data.map((item: any) => ({
          productId: Number(item.productId),
          name: item.productName || "無名",
          imageUrl: item.imageUrl || "",
          stock: Number(item.currentQuantity) || 0,
          threshold: Number(item.minThreshold) || 0,
          lastUpdated: item.lastUpdated || new Date().toISOString(),
        }));
        setApiInventory(inventoryItems);
      }

      // 4. Cập nhật store (nếu cần)
      foodIds.forEach((id) => {
        updateInventory(id, AUTO_ORDER_CONFIG.DEFAULT_START_QUANTITY);
      });

      // 5. Đánh dấu đã reset
      markInventoryResetDone();
      setIsResetDone(true);
      setBusinessDate(getCurrentBusinessDate());

      toast.success(isRetry ? "再リセット完了！" : "在庫リセット完了！");
    } catch (e) {
      console.error("Error resetting inventory:", e);
      toast.error("リセット失敗: " + (e as Error).message);
    } finally {
      setIsResetting(false);
    }
  };

  const handleAutoOrderCheck = async () => {
    setIsAutoOrdering(true);
    try {
      // Tìm các sản phẩm cần đặt hàng
      const productsToOrder = mergedData.filter((item) => {
        const stock = Number(item.stock) || 0;
        const threshold = Number(item.threshold) || 0;
        return stock <= threshold;
      });

      let createdCount = 0;

      // Tạo factory request cho từng sản phẩm
      for (const item of productsToOrder) {
        try {
          // Kiểm tra xem đã có request chưa hoàn thành chưa
          const hasActiveReq = factoryRequests.some(
            (r) =>
              r.product_id === item.productId.toString() &&
              (r.status === "PENDING" || r.status === "PARTIAL")
          );

          if (hasActiveReq) {
            console.log(`Đã có request đang chờ cho ${item.name}`);
            continue;
          }

          // Tính số lượng cần đặt
          const suggestedQuantity = Math.max(10, item.threshold - item.stock + 10);

          // Tạo factory request
          await factoryRequestApi.createFactoryRequest({
            productId: item.productId,
            quantity: suggestedQuantity,
            etaAt: addMinutes(new Date(), 5).toISOString(),
          });

          createdCount++;
        } catch (error) {
          console.error(`Lỗi khi tạo request cho ${item.name}:`, error);
        }
      }

      if (createdCount > 0) {
        toast.success(`${createdCount}件の自動発注を作成しました`);

        // Refresh danh sách factory requests
        const response = await factoryRequestApi.getFactoryRequests();
        const requests = response.data || [];
        const mappedRequests: FactoryRequest[] = requests.map((req: any) => ({
          request_id: req.request_id?.toString() || "",
          product_id: req.product_id?.toString() || "",
          product_name: req.product_name || "Unknown Product",
          request_quantity: Number(req.request_quantity) || 0,
          delivered_quantity: Number(req.delivered_quantity) || 0,
          created_at: req.created_at || new Date().toISOString(),
          eta_at: req.eta_at || new Date().toISOString(),
          note: req.note,
          status: (req.status || "PENDING") as FactoryRequest["status"],
          business_date: req.business_date || getLocalBusinessDate(),
        }));

        setFactoryRequests(mappedRequests);
      } else {
        toast.success("自動発注チェック完了: 新規発注は必要ありません");
      }
    } catch (error) {
      console.error("Error checking auto order:", error);
      toast.error("自動発注チェックに失敗しました");
    } finally {
      setIsAutoOrdering(false);
    }
  };

  const handleThresholdChange = async (productId: number, newThreshold: number) => {
    try {
      await updateThreshold(productId, newThreshold);

      // Cập nhật local state
      // Cập nhật apiInventory state
      setApiInventory((prev) =>
        prev.map((item) =>
          item.productId === productId ? { ...item, threshold: newThreshold } : item
        )
      );

      return true;
    } catch (error) {
      console.error("Failed to update threshold:", error);
      throw error;
    }
  };

  // Hiển thị loading nếu đang fetch
  const isLoading = isLoadingInventory || isLoadingFactoryRequests;

  return (
    <div className="flex h-full flex-col bg-slate-50/50 p-6 font-sans text-slate-800">
      {/* Page Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-black tracking-tight text-slate-900">
            <Factory className="h-8 w-8 text-orange-600" />
            在庫管理
          </h1>
          <div className="mt-2 flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-slate-100 bg-white px-4 py-2 text-sm font-bold text-slate-600 shadow-sm">
              <span className="text-slate-400">営業日:</span>
              <span className="font-mono text-blue-600">{businessDate}</span>
            </div>
            {isResetDone && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-green-100 bg-green-50 px-3 py-2 text-xs font-bold text-green-700 shadow-sm">
                <CheckCircle2 className="h-4 w-4" />
                リセット完了
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {isLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loading message="在庫データを読み込み中..." />
        </div>
      ) : (
        <div className="flex-1 overflow-hidden">
          <InventoryTable
            data={mergedData}
            factoryRequests={factoryRequests}
            onOpenRequestModal={openRequestModal}
            handleResetDailyInventory={handleResetDailyInventory}
            isResetting={isResetting}
            handleAutoOrderCheck={handleAutoOrderCheck}
            isAutoOrdering={isAutoOrdering}
            onThresholdChange={handleThresholdChange}
          />
        </div>
      )}

      {/* Modals */}
      <ConfirmDialog
        open={confirmOpen}
        message="本当に新しい日を開始しますか？"
        onConfirm={() => resetLogic(false)}
        onCancel={() => setConfirmOpen(false)}
      />
      <ConfirmDialog
        open={confirmResetAgain}
        message="既にリセット済みです。再実行しますか？"
        onConfirm={() => resetLogic(true)}
        onCancel={() => setConfirmResetAgain(false)}
      />
      <RequestFactoryModal
        isOpen={requestModal.isOpen}
        onClose={() => setRequestModal((prev) => ({ ...prev, isOpen: false }))}
        target={requestModal.target}
        qty={requestModal.qty}
        eta={requestModal.eta}
        note={requestModal.note}
        onQtyChange={(qty) => setRequestModal((prev) => ({ ...prev, qty }))}
        onEtaChange={(eta) => setRequestModal((prev) => ({ ...prev, eta }))}
        onNoteChange={(note) => setRequestModal((prev) => ({ ...prev, note }))}
        onSubmit={handleCreateFactoryRequest}
      />
    </div>
  );
};

export default InventoryPage;
