import React, { useEffect, useState } from "react";
import { Save } from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate, useParams } from "react-router-dom";

import { Product, Category } from "@/types";
import { productApi, categoryApi, IMAGE_BASE_URL } from "@/api/api";

type ProductTypeFE = "FOOD" | "DRINK" | "ALCOHOL";

type FormState = {
  name: string;
  price: number;
  type: ProductTypeFE;
  is_alcoholic: boolean;
  is_active: boolean;
  category_id: string;
  qty: number;
};

const mapProductTypeFromBE = (type: string): ProductTypeFE => {
  if (type === "FOOD" || type === "DRINK" || type === "ALCOHOL") return type;
  return "FOOD";
};

const mapProductTypeToBE = (type: ProductTypeFE): string => type;

const AddProduct: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const isEdit = Boolean(id);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");

  const [form, setForm] = useState<FormState>({
    name: "",
    price: 0,
    type: "FOOD",
    is_alcoholic: false,
    is_active: true,
    category_id: "",
    qty: 0,
  });

  // Load categories
  useEffect(() => {
    categoryApi
      .getCategories()
      .then((res) => {
        setCategories(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        console.error("Failed to load categories:", err);
        toast.error("カテゴリの読み込みに失敗しました");
      });
  }, []);

  // Load product data if editing
  useEffect(() => {
    if (!id) return;

    productApi
      .getProductById(Number(id))
      .then((res) => {
        const p: Product = res.data;
        console.log("Product data:", p);

        setForm({
          name: p.name,
          price: p.price,
          type: mapProductTypeFromBE(p.type),
          is_alcoholic: p.isAlcoholic || false,
          is_active: p.isActive,
          category_id: p.categoryId?.toString() || "",
          qty: p.qty || 0, // API trả về field "quantity"
        });

        if (p.imageUrl) {
          // Tạo URL đầy đủ cho ảnh preview
          if (p.imageUrl.startsWith("http")) {
            setPreview(p.imageUrl);
          } else {
            setPreview(`${IMAGE_BASE_URL}/${p.imageUrl}`);
          }
        }
      })
      .catch((err) => {
        console.error("Failed to load product:", err);
        toast.error("商品が見つかりません");
        navigate("/orders/all");
      });
  }, [id, navigate]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const buildFormData = () => {
    const fd = new FormData();

    fd.append("name", form.name);
    fd.append("price", String(form.price));
    fd.append("type", mapProductTypeToBE(form.type));
    fd.append("alcoholic", String(form.is_alcoholic));
    fd.append("isActive", String(form.is_active));
    fd.append("categoryId", form.category_id);
    fd.append("qty", String(form.qty));

    if (!isEdit) {
      // Kiểm tra giá trị qty
      console.log("🔍 Raw qty from form:", form.qty, typeof form.qty);

      const qtyValue = parseInt(String(form.qty), 10);
      console.log("🔍 Parsed qty:", qtyValue, typeof qtyValue);

      if (isNaN(qtyValue) || qtyValue < 0) {
        toast.error("有効な在庫数を入力してください");
        return null;
      }

      // Gửi qty dưới dạng string
      fd.append("qty", String(qtyValue));
      console.log("✅ Sending qty:", qtyValue);
    }

    if (imageFile) {
      fd.append("img", imageFile);
      console.log("✅ Sending image:", imageFile.name);
    }

    // Log tất cả FormData
    console.log("📦 FORM DATA ENTRIES:");
    for (let pair of fd.entries()) {
      console.log(`   ${pair[0]}: ${pair[1]}`);
    }

    return fd;
  };

  const handleSubmit = async () => {
    // Validation
    if (!form.name?.trim()) {
      toast.error("商品名を入力してください");
      return;
    }

    if (!form.category_id) {
      toast.error("カテゴリを選択してください");
      return;
    }

    if (!form.price || Number(form.price) <= 0) {
      toast.error("価格は0より大きい必要があります");
      return;
    }

    if (!isEdit && (!form.qty || form.qty < 0)) {
      toast.error("初期在庫数を入力してください");
      return;
    }

    setLoading(true);

    try {
      const formData = buildFormData();

      // Debug log
      console.log("Submitting form data:");
      for (let pair of formData.entries()) {
        console.log(pair[0] + ": " + pair[1]);
      }

      let response;
      if (isEdit && id) {
        response = await productApi.updateProduct(Number(id), formData);
        console.log("Update response:", response);
        toast.success("商品を更新しました");
      } else {
        response = await productApi.createProduct(formData);
        console.log("Create response:", response);
        toast.success("商品を追加しました");
      }

      navigate("/orders/all");
    } catch (err: any) {
      console.error("Submit error:", err);

      if (err.response) {
        console.error("Error response:", err.response.data);
        console.error("Error status:", err.response.status);

        if (err.response.status === 400) {
          const message =
            err.response.data?.message || err.response.data || "入力内容に誤りがあります";
          toast.error(message);
        } else if (err.response.status === 405) {
          toast.error("APIメソッドが正しくありません");
        } else if (err.response.status === 500) {
          toast.error("サーバーエラーが発生しました");
        } else {
          toast.error(`エラー: ${err.response.status}`);
        }
      } else if (err.request) {
        console.error("No response:", err.request);
        toast.error("サーバーから応答がありません");
      } else {
        toast.error("システムエラーが発生しました");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen items-start overflow-y-auto bg-slate-50 p-6">
      <div className="mx-auto w-full max-w-2xl rounded-2xl bg-white p-6 shadow-lg">
        <h2 className="mb-6 text-2xl font-bold">{isEdit ? "商品編集" : "商品追加"}</h2>

        {/* 商品名 */}
        <div className="mb-4">
          <label className="font-semibold">商品名</label>
          <input
            name="name"
            value={form.name}
            onChange={handleChange}
            className="mt-1 w-full rounded-xl border px-4 py-2"
            placeholder="例: 食パン（角食パン）"
          />
        </div>

        {/* 価格 */}
        <div className="mb-4">
          <label className="font-semibold">価格 (¥)</label>
          <input
            name="price"
            type="number"
            min={0}
            value={form.price}
            onChange={handleChange}
            className="mt-1 w-full rounded-xl border px-4 py-2"
            placeholder="例: 1000"
          />
        </div>

        {/* カテゴリー */}
        <div className="mb-4">
          <label className="font-semibold">カテゴリー</label>
          <select
            name="category_id"
            value={form.category_id}
            onChange={handleChange}
            className="mt-1 w-full rounded-xl border px-4 py-2"
          >
            <option value="">選択してください</option>
            {categories.map((c) => (
              <option key={c.categoryId} value={c.categoryId}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* 商品タイプ */}
        <div className="mb-4">
          <label className="font-semibold">商品タイプ</label>
          <select
            name="type"
            value={form.type}
            onChange={handleChange}
            className="mt-1 w-full rounded-xl border px-4 py-2"
          >
            <option value="FOOD">Food (食品)</option>
            <option value="DRINK">Drink (飲料)</option>
            <option value="ALCOHOL">Alcohol (アルコール)</option>
          </select>
        </div>

        {/* アルコール */}
        <div className="mb-4 flex items-center gap-2">
          <input
            type="checkbox"
            name="is_alcoholic"
            checked={form.is_alcoholic}
            onChange={handleChange}
            id="alcoholic-checkbox"
          />
          <label htmlFor="alcoholic-checkbox">アルコール商品</label>
        </div>

        {/* 初期在庫数 - ĐỔI TÊN THÀNH qty */}
        {!isEdit && (
          <div className="mb-4">
            <label className="font-semibold">初期在庫数</label>
            <input
              name="qty" // ĐỔI TÊN THÀNH quantity
              type="number"
              min={0}
              value={form.qty}
              onChange={handleChange}
              className="mt-1 w-full rounded-xl border px-4 py-2"
              placeholder="例: 20"
            />
            <p className="mt-1 text-xs text-slate-500">
              ※ 商品登録時の初期在庫数を入力してください
            </p>
          </div>
        )}

        {/* KHI SỬA - HIỂN THỊ SỐ LƯỢNG HIỆN TẠI */}
        {isEdit && (
          <div className="mb-4">
            <label className="font-semibold">現在の在庫数</label>
            <input
              value={form.qty}
              readOnly
              disabled
              className="mt-1 w-full rounded-xl border bg-slate-50 px-4 py-2 text-slate-500"
            />
            <p className="mt-1 text-xs text-slate-500">※ 在庫数は在庫管理画面から変更できます</p>
          </div>
        )}

        {/* 画像 */}
        <div className="mb-4">
          <label className="mb-1 block font-semibold">画像アップロード</label>
          <input
            type="file"
            accept="image/*"
            onChange={handleImageChange}
            className="block w-full text-sm text-slate-500 file:mr-4 file:rounded-full file:border-0 file:bg-orange-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-orange-700 hover:file:bg-orange-100"
          />
          {preview && (
            <img
              src={preview}
              alt="preview"
              className="mt-3 h-32 w-32 rounded-lg border object-cover"
            />
          )}
        </div>

        {/* 販売中 */}
        <div className="mb-6 flex items-center gap-2">
          <input
            type="checkbox"
            name="is_active"
            checked={form.is_active}
            onChange={handleChange}
            id="active-checkbox"
          />
          <label htmlFor="active-checkbox">販売中</label>
        </div>

        <button
          onClick={handleSubmit}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3 text-lg font-bold text-white hover:bg-orange-700 disabled:opacity-50"
        >
          <Save className="h-5 w-5" />
          {loading ? "処理中..." : isEdit ? "更新" : "追加"}
        </button>
      </div>
    </div>
  );
};

export default AddProduct;
