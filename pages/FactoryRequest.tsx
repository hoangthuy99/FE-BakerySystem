import React, { useState, useEffect, useMemo, useCallback } from "react";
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
  PlusCircle,
} from "lucide-react";
import { factoryRequestApi } from "@/api/api";
import { formatDateTime, getLocalBusinessDate, dateHelper } from "@/utils/date";
import dayjs from "dayjs";
import toast from "react-hot-toast";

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

// Partial Delivery Modal Component
const PartialDeliveryModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  request: FactoryRequest | null;
  onSubmit: (requestId: string, quantity: number) => Promise<void>;
}> = ({ isOpen, onClose, request, onSubmit }) => {
  const [quantity, setQuantity] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !request) return null;

  const remainingQuantity = request.request_quantity - request.delivered_quantity;

  const handleSubmit = async () => {
    if (quantity <= 0) {
      toast.error("数量を入力してください");
      return;
    }
    if (quantity > remainingQuantity) {
      toast.error(`残り数量は${remainingQuantity}個までです`);
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit(request.request_id, quantity);
      onClose();
    } catch (error) {
      console.error("Error submitting partial delivery:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="animate-in fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm transition-all">
      <div className="animate-in zoom-in-95 w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <div>
            <div className="text-xl font-black text-slate-800">部分納品</div>
            <div className="mt-1 text-xs font-bold text-slate-500">{request.product_name}</div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full bg-slate-100 p-2 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          <div className="mb-6 rounded-xl bg-blue-50 p-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-bold text-slate-500 uppercase">依頼数量</div>
                <div className="text-2xl font-black text-slate-800">{request.request_quantity}</div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-500 uppercase">納品済み</div>
                <div className="text-2xl font-black text-green-600">
                  {request.delivered_quantity}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-500 uppercase">残り数量</div>
                <div className="text-2xl font-black text-orange-600">{remainingQuantity}</div>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">今回納品数量</label>
            <div className="relative">
              <input
                type="number"
                min={1}
                max={remainingQuantity}
                value={quantity || ""}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-lg font-bold text-slate-800 transition-all outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                placeholder="数量を入力"
                autoFocus
              />
              <span className="absolute top-1/2 right-4 -translate-y-1/2 font-bold text-slate-400">
                個
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              ※ 最大 {remainingQuantity} 個まで入力できます
            </p>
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
            onClick={handleSubmit}
            disabled={isSubmitting || quantity <= 0 || quantity > remainingQuantity}
            className="rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-orange-200 transition-all hover:-translate-y-0.5 hover:bg-orange-700 hover:shadow-orange-300 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                処理中...
              </>
            ) : (
              "納品する"
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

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

// History Tab Component
const HistoryTabContent: React.FC<{
  requests: FactoryRequest[];
  filters: { date: string; sortBy: string; status: string };
  onFiltersChange: (filters: { date?: string; sortBy?: string; status?: string }) => void;
  isLoading: boolean;
  onOpenPartialDelivery: (req: FactoryRequest) => void;
  onCancelRequest: (id: string) => void;
}> = ({
  requests,
  filters,
  onFiltersChange,
  isLoading,
  onOpenPartialDelivery,
  onCancelRequest,
}) => {
  return (
    <div className="flex h-full flex-col gap-6">
      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="group relative">
              <Calendar className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-hover:text-orange-500" />
              <input
                type="date"
                value={filters.date}
                onChange={(e) => onFiltersChange({ date: e.target.value })}
                className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-9 text-sm font-bold text-slate-700 transition-all outline-none focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-100"
              />
            </div>
            <div className="group relative">
              <Filter className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-hover:text-orange-500" />
              <select
                value={filters.status}
                onChange={(e) => onFiltersChange({ status: e.target.value })}
                className="cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-8 pl-9 text-sm font-bold text-slate-700 transition-all outline-none focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-100"
              >
                <option value="all">すべての状態</option>
                <option value="PENDING">発注中 (Pending)</option>
                <option value="PARTIAL">一部納品 (Partial)</option>
                <option value="DELIVERED">完了 (Done)</option>
                <option value="CANCELLED">キャンセル</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-500">
                <ChevronRight className="h-4 w-4 rotate-90" />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-sm font-bold text-slate-500 md:block">
              計 <span className="text-lg font-black text-slate-800">{requests.length}</span> 件
            </div>
          </div>
        </div>
      </div>

      {/* Content Grid */}
      <div className="custom-scrollbar flex-1 overflow-y-auto pr-1">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {isLoading ? (
            <div className="col-span-full flex flex-col items-center justify-center py-20 text-slate-400">
              <Loader2 className="mb-3 h-10 w-10 animate-spin text-orange-500" />
              <p>履歴を読み込み中...</p>
            </div>
          ) : requests.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 py-20 text-slate-400">
              <p>該当する履歴がありません</p>
            </div>
          ) : (
            requests.map((req) => {
              const remainingQuantity = req.request_quantity - req.delivered_quantity;
              const canReceive = req.status === "PENDING" || req.status === "PARTIAL";
              const progressVal = Number(req.delivered_quantity) || 0;
              const progressMax = Number(req.request_quantity) || 1;
              const isCompleted = req.status === "DELIVERED";
              const isPartial = req.status === "PARTIAL";

              return (
                <div
                  key={req.request_id}
                  className={`group relative flex flex-col rounded-2xl border bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg ${
                    canReceive
                      ? "border-slate-200 hover:border-orange-200"
                      : "border-slate-100 opacity-80 hover:opacity-100"
                  }`}
                >
                  <div className="mb-4 flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                        <Clock className="h-3 w-3" />
                        {formatDateTime(req.created_at, "YYYY/MM/DD HH:mm")}
                      </div>
                      <div
                        className="mt-1 line-clamp-1 text-lg font-bold text-slate-800 transition-colors group-hover:text-orange-600"
                        title={req.product_name}
                      >
                        {req.product_name}
                      </div>
                    </div>

                    <div
                      className={`rounded-xl p-2 ${
                        req.status === "DELIVERED"
                          ? "bg-green-50 text-green-600"
                          : req.status === "PENDING"
                            ? "bg-yellow-50 text-yellow-600"
                            : req.status === "PARTIAL"
                              ? "bg-orange-50 text-orange-600"
                              : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      {req.status === "DELIVERED" && <CheckCircle2 className="h-5 w-5" />}
                      {req.status === "PENDING" && <Clock className="h-5 w-5" />}
                      {req.status === "PARTIAL" && <PackageCheck className="h-5 w-5" />}
                      {req.status === "CANCELLED" && <X className="h-5 w-5" />}
                    </div>
                  </div>

                  <div className="mb-5 space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <div className="flex items-end justify-between text-sm">
                      <span className="text-xs font-bold text-slate-500">進捗</span>
                      <span className="font-bold text-slate-800">
                        <span className={progressVal > 0 ? "text-blue-600" : ""}>
                          {progressVal}
                        </span>
                        <span className="mx-1 text-xs text-slate-300">/</span>
                        {progressMax}
                      </span>
                    </div>
                    <ProgressBar
                      value={progressVal}
                      max={progressMax}
                      colorClass={
                        isCompleted ? "bg-green-500" : isPartial ? "bg-orange-500" : "bg-blue-500"
                      }
                    />

                    {/* Hiển thị số lượng còn lại */}
                    {isPartial && (
                      <div className="mt-1 flex items-center justify-between text-xs">
                        <span className="font-bold text-orange-600">残り数量:</span>
                        <span className="font-black text-orange-600">{remainingQuantity}個</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-3">
                    <span
                      className={`inline-flex items-center rounded-lg px-2.5 py-1 text-[10px] font-bold tracking-wide uppercase ${
                        req.status === "PENDING"
                          ? "bg-yellow-100 text-yellow-700"
                          : req.status === "PARTIAL"
                            ? "bg-orange-100 text-orange-700"
                            : req.status === "DELIVERED"
                              ? "bg-green-100 text-green-700"
                              : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {req.status === "PENDING" && "発注中"}
                      {req.status === "PARTIAL" && `残 ${remainingQuantity}`}
                      {req.status === "DELIVERED" && "完了"}
                      {req.status === "CANCELLED" && "取消済"}
                    </span>

                    {canReceive && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => onCancelRequest(req.request_id)}
                          className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                          title="キャンセル"
                        >
                          <X className="h-5 w-5" />
                        </button>
                        <button
                          onClick={() => onOpenPartialDelivery(req)}
                          className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-md shadow-blue-200 transition-all hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-blue-300"
                        >
                          <PlusCircle className="h-4 w-4" />
                          {req.status === "PARTIAL" ? "追加納品" : "入庫"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

// Main FactoryRequest Component
const FactoryRequest: React.FC = () => {
  const [factoryRequests, setFactoryRequests] = useState<FactoryRequest[]>([]);
  const [isLoadingFactoryRequests, setIsLoadingFactoryRequests] = useState<boolean>(true);
  const [partialModal, setPartialModal] = useState<{
    isOpen: boolean;
    request: FactoryRequest | null;
  }>({
    isOpen: false,
    request: null,
  });

  const [historyFilters, setHistoryFilters] = useState({
    status: "all",
    date: getLocalBusinessDate(),
    sortBy: "newest",
  });

  // Fetch factory requests
  const fetchFactoryRequests = useCallback(async () => {
    try {
      setIsLoadingFactoryRequests(true);
      const response = await factoryRequestApi.getFactoryRequests();
      const requests = response.data || [];

      // Filter by date
      const filteredRequests = requests.filter((req: any) => {
        if (!req.created_at) return false;
        const requestDate = dayjs(req.created_at).format("YYYY-MM-DD");
        return requestDate === historyFilters.date;
      });

      // Map to FactoryRequest type
      const mappedRequests: FactoryRequest[] = filteredRequests.map((req: any) => ({
        request_id: req.request_id?.toString() || "",
        product_id: req.product_id?.toString() || "",
        product_name: req.product_name || "Unknown Product",
        request_quantity: Number(req.quantity) || 0,
        delivered_quantity: Number(req.delivered_quantity) || 0,
        created_at: req.created_at || new Date().toISOString(),
        eta_at: req.eta_at || new Date().toISOString(),
        note: req.note,
        status: (req.status || "PENDING") as FactoryRequest["status"],
        business_date: req.created_at
          ? dayjs(req.created_at).format("YYYY-MM-DD")
          : historyFilters.date,
      }));

      setFactoryRequests(mappedRequests);
    } catch (error) {
      console.error("Error fetching factory requests:", error);
      toast.error("工場依頼の取得に失敗しました");
      setFactoryRequests([]);
    } finally {
      setIsLoadingFactoryRequests(false);
    }
  }, [historyFilters.date]);

  useEffect(() => {
    fetchFactoryRequests();
  }, [fetchFactoryRequests]);

  // Filter requests
  const filteredHistoryRequests = useMemo(() => {
    let filtered = factoryRequests;
    if (historyFilters.status !== "all") {
      filtered = filtered.filter((req) => req.status === historyFilters.status);
    }
    return filtered.sort((a, b) => {
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [factoryRequests, historyFilters.status]);

  const handleHistoryFilterChange = useCallback(
    (filters: { date?: string; sortBy?: string; status?: string }) => {
      setHistoryFilters((prev) => ({ ...prev, ...filters }));
    },
    []
  );

  const handleCancelRequest = async (requestId: string) => {
    try {
      await factoryRequestApi.updateFactoryRequestStatus(Number(requestId), "CANCELLED");
      toast.success("キャンセルしました");
      fetchFactoryRequests(); // Refresh data
    } catch (error) {
      console.error("Error cancelling request:", error);
      toast.error("キャンセルに失敗しました");
    }
  };

  const handleOpenPartialDelivery = (req: FactoryRequest) => {
    setPartialModal({
      isOpen: true,
      request: req,
    });
  };

  const handlePartialDelivery = async (requestId: string, quantity: number) => {
    try {
      console.log(`Receiving ${quantity} items for request ${requestId}`);

      // Gọi API với method PUT
      const response = await factoryRequestApi.receiveFactoryRequest(Number(requestId), {
        deliveredQuantity: quantity,
      });

      toast.success(`${quantity}個を納品しました`);
      fetchFactoryRequests(); // Refresh data
    } catch (error) {
      console.error("Error receiving factory request:", error);
      toast.error("納品に失敗しました");
      throw error;
    }
  };

  return (
    <div className="flex h-full flex-col bg-slate-50/50 p-6 font-sans text-slate-800">
      {/* Page Header */}
      <div className="mb-6">
        <h1 className="flex items-center gap-3 text-3xl font-black tracking-tight text-slate-900">
          <Factory className="h-8 w-8 text-orange-600" />
          発注履歴
        </h1>
        <div className="mt-2 flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-100 bg-white px-4 py-2 text-sm font-bold text-slate-600 shadow-sm">
            <span className="text-slate-400">表示日付:</span>
            <span className="font-mono text-blue-600">{historyFilters.date}</span>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-hidden">
        <HistoryTabContent
          requests={filteredHistoryRequests}
          filters={historyFilters}
          onFiltersChange={handleHistoryFilterChange}
          isLoading={isLoadingFactoryRequests}
          onOpenPartialDelivery={handleOpenPartialDelivery}
          onCancelRequest={handleCancelRequest}
        />
      </div>

      {/* Partial Delivery Modal */}
      <PartialDeliveryModal
        isOpen={partialModal.isOpen}
        onClose={() => setPartialModal({ isOpen: false, request: null })}
        request={partialModal.request}
        onSubmit={handlePartialDelivery}
      />
    </div>
  );
};

export default FactoryRequest;
