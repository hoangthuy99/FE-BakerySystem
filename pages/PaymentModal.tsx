import { Plus } from "lucide-react";
import { useState } from "react";

export type PaymentMethod = "CASH" | "CARD" | "QR";

interface PaymentModalProps {
  isOpen: boolean;
  totalAmount: number;
  isProcessing: boolean;
  onClose: () => void;
  onConfirm: (paymentMethod: PaymentMethod, cardInfo?: CardInfo) => void;
}

interface CardInfo {
  cardNumber: string;
  expiry: string;
  cvv: string;
  holderName: string;
}

export default function PaymentModal({
  isOpen,
  totalAmount,
  isProcessing,
  onClose,
  onConfirm,
}: PaymentModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [cashReceived, setCashReceived] = useState<number | "">("");

  const [cardInfo, setCardInfo] = useState<CardInfo>({
    cardNumber: "",
    expiry: "",
    cvv: "",
    holderName: "",
  });
  const [cardErrors, setCardErrors] = useState({
    cardNumber: "",
    expiry: "",
    cvv: "",
    holderName: "",
  });
  const changeAmount = typeof cashReceived === "number" ? cashReceived - totalAmount : 0;

  const validateCard = () => {
    const errors = {
      cardNumber: "",
      expiry: "",
      cvv: "",
      holderName: "",
    };

    if (cardInfo.cardNumber.length < 12) {
      errors.cardNumber = "カード番号を正しく入力してください";
    }

    if (!/^\d{2}\/\d{2}$/.test(cardInfo.expiry)) {
      errors.expiry = "有効期限を正しく入力してください (MM/YY)";
    }

    if (cardInfo.cvv.length < 3) {
      errors.cvv = "CVVを正しく入力してください";
    }

    if (!cardInfo.holderName.trim()) {
      errors.holderName = "カード名義人を入力してください";
    }

    setCardErrors(errors);

    return !Object.values(errors).some(Boolean);
  };

  if (!isOpen) return null;

  const isCardValid =
    cardInfo.cardNumber.length >= 12 &&
    cardInfo.expiry.length >= 4 &&
    cardInfo.cvv.length >= 3 &&
    cardInfo.holderName.length > 0;

  const canSubmit =
    paymentMethod === "CASH" || paymentMethod === "QR" || (paymentMethod === "CARD" && isCardValid);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h3 className="text-lg font-bold text-slate-800">お支払い方法</h3>
          <button onClick={onClose} className="rounded-full p-1 hover:bg-slate-200">
            <Plus className="h-6 w-6 rotate-45" />
          </button>
        </div>

        {/* Payment method selector */}
        <div className="grid grid-cols-3 gap-2 p-4">
          {[
            { type: "CASH", label: "現金" },
            { type: "CARD", label: "カード" },
            { type: "QR", label: "QR決済" },
          ].map((item) => (
            <button
              key={item.type}
              onClick={() => setPaymentMethod(item.type as PaymentMethod)}
              className={`rounded-xl py-2 font-semibold transition ${
                paymentMethod === item.type
                  ? "bg-orange-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="px-6 py-4">
          {/* CASH */}
          {/* CASH */}
          {paymentMethod === "CASH" && (
            <div className="space-y-6">
              {/* Tổng tiền */}
              <div className="text-center">
                <p className="text-sm font-semibold text-slate-500">お支払い合計</p>
                <p className="mt-2 text-4xl font-black text-slate-800">
                  ¥{totalAmount.toLocaleString()}
                </p>
              </div>

              {/* Tiền khách đưa */}
              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-600">
                  お預かり金額
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="現金に入力"
                  value={cashReceived}
                  onChange={(e) =>
                    setCashReceived(e.target.value === "" ? "" : Number(e.target.value))
                  }
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-lg focus:ring-2 focus:ring-orange-300 focus:outline-none"
                />
              </div>

              {/* Tiền thừa / cảnh báo */}
              {typeof cashReceived === "number" && (
                <div
                  className={`rounded-xl p-4 text-center font-bold ${
                    changeAmount >= 0 ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"
                  }`}
                >
                  {changeAmount >= 0 ? (
                    <>
                      お釣り：
                      <span className="ml-2 text-2xl">¥{changeAmount.toLocaleString()}</span>
                    </>
                  ) : (
                    <>金額が不足しています</>
                  )}
                </div>
              )}
            </div>
          )}

          {/* CARD */}
          {paymentMethod === "CARD" && (
            <div className="space-y-4">
              {/* カード番号 */}
              <div>
                <input
                  autoComplete="off"
                  placeholder="カード番号"
                  value={cardInfo.cardNumber}
                  onChange={(e) => setCardInfo({ ...cardInfo, cardNumber: e.target.value })}
                  className={`w-full rounded-xl border px-4 py-3 focus:ring-2 focus:outline-none ${
                    cardErrors.cardNumber
                      ? "border-red-500 focus:ring-red-300"
                      : "border-slate-300 focus:ring-orange-300"
                  }`}
                />
                {cardErrors.cardNumber && (
                  <p className="mt-1 text-sm text-red-500">{cardErrors.cardNumber}</p>
                )}
              </div>

              {/* 有効期限 & CVV */}
              <div className="flex gap-3">
                <div className="w-1/2">
                  <input
                    autoComplete="off"
                    placeholder="MM / YY"
                    value={cardInfo.expiry}
                    onChange={(e) => setCardInfo({ ...cardInfo, expiry: e.target.value })}
                    className={`w-full rounded-xl border px-4 py-3 focus:ring-2 focus:outline-none ${
                      cardErrors.expiry
                        ? "border-red-500 focus:ring-red-300"
                        : "border-slate-300 focus:ring-orange-300"
                    }`}
                  />
                  {cardErrors.expiry && (
                    <p className="mt-1 text-sm text-red-500">{cardErrors.expiry}</p>
                  )}
                </div>

                <div className="w-1/2">
                  <input
                    autoComplete="off"
                    placeholder="CVV"
                    value={cardInfo.cvv}
                    onChange={(e) => setCardInfo({ ...cardInfo, cvv: e.target.value })}
                    className={`w-full rounded-xl border px-4 py-3 focus:ring-2 focus:outline-none ${
                      cardErrors.cvv
                        ? "border-red-500 focus:ring-red-300"
                        : "border-slate-300 focus:ring-orange-300"
                    }`}
                  />
                  {cardErrors.cvv && <p className="mt-1 text-sm text-red-500">{cardErrors.cvv}</p>}
                </div>
              </div>

              {/* カード名義人 */}
              <div>
                <input
                  autoComplete="off"
                  placeholder="カード名義人"
                  value={cardInfo.holderName}
                  onChange={(e) => setCardInfo({ ...cardInfo, holderName: e.target.value })}
                  className={`w-full rounded-xl border px-4 py-3 focus:ring-2 focus:outline-none ${
                    cardErrors.holderName
                      ? "border-red-500 focus:ring-red-300"
                      : "border-slate-300 focus:ring-orange-300"
                  }`}
                />
                {cardErrors.holderName && (
                  <p className="mt-1 text-sm text-red-500">{cardErrors.holderName}</p>
                )}
              </div>
            </div>
          )}

          {/* QR */}
          {paymentMethod === "QR" && (
            <div className="flex flex-col items-center gap-4">
              <p className="text-sm font-semibold text-slate-600">QRコードをスキャンしてください</p>

              <div className="flex h-100 w-100 items-center justify-center rounded-xl bg-slate-100">
                <img src="../img/QR.jpg" alt="QR Code" className="h-100 w-110 object-contain" />
              </div>

              <p className="text-sm text-slate-500">金額: ¥{totalAmount.toLocaleString()}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t bg-slate-50 p-4">
          <button
            onClick={() => {
              if (paymentMethod === "CARD") {
                const ok = validateCard();
                if (!ok) return;
              }

              onConfirm(paymentMethod, paymentMethod === "CARD" ? cardInfo : undefined);
            }}
            disabled={isProcessing}
            className="flex w-full items-center justify-center rounded-xl bg-orange-600 py-4 text-lg font-bold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {isProcessing ? "処理中..." : "会計を完了する"}
          </button>
        </div>
      </div>
    </div>
  );
}
