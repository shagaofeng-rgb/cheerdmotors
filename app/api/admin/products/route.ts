import { requireAdminApiSession } from "@/lib/adminAuth";
import { listAdminProducts, writeAdminStore, type AdminProduct } from "@/lib/backendStore";
import { randomUUID } from "node:crypto";
import { validCatalogIdentifier } from "@/lib/checkout";
import { isPublicProductCategory, storefrontCategorySlug, validProductImage } from "@/lib/storefrontCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function text(formData: FormData, key: string, limit = 240) {
  return String(formData.get(key) || "").trim().slice(0, limit);
}

function publishStatus(value: string): AdminProduct["status"] {
  return ["draft", "published", "unpublished", "scheduled", "archived"].includes(value) ? (value as AdminProduct["status"]) : "draft";
}

export async function GET() {
  const { response } = await requireAdminApiSession();
  if (response) return response;
  return Response.json({ products: await listAdminProducts() });
}

export async function POST(request: Request) {
  const { response } = await requireAdminApiSession();
  if (response) return response;
  const formData = await request.formData();
  const now = new Date().toISOString();
  const categorySlug = text(formData, "categorySlug", 120);
  const editId = text(formData, "id");
  const slug = text(formData, "slug", 120);
  const name = text(formData, "name", 180);
  const status = publishStatus(text(formData, "status", 24));
  const coverImage = text(formData, "coverImage", 500);
  const galleryImages = text(formData, "galleryImages", 2000).split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean);
  const price = Number(text(formData, "price", 24) || 0);
  const comparePrice = Number(text(formData, "compareAtPrice", 24) || 0);
  const stock = Number(text(formData, "stock", 24) || 0);
  const moq = Number(text(formData, "moq", 24) || 1);
  const sortOrder = Number(text(formData, "sortOrder", 24) || 999);
  const specs = text(formData, "specifications", 2500).split(/\r?\n/).flatMap((line) => {
    const separator = line.indexOf(":");
    if (separator <= 0 || !line.slice(separator + 1).trim()) return [];
    return [{ label: line.slice(0, separator).trim(), value: line.slice(separator + 1).trim() }];
  });
  function redirect(error?: string) {
    const params = new URLSearchParams(error ? { error, ...(editId ? { edit: slug } : {}) } : { saved: slug });
    return Response.redirect(new URL(`/admin/products?${params}`, request.url), 303);
  }
  if (!validCatalogIdentifier(slug) || !name || [price, comparePrice].some((value) => !Number.isFinite(value) || value < 0 || value > 1_000_000) || [stock, moq, sortOrder].some((value) => !Number.isSafeInteger(value) || value < 0 || value > 1_000_000) || moq < 1) return redirect("invalid");
  if ((coverImage && !validProductImage(coverImage)) || galleryImages.some((image) => !validProductImage(image))) return redirect("image");
  if (status === "published" && (!coverImage || !isPublicProductCategory(storefrontCategorySlug(categorySlug)))) return redirect("publish");
  try {
    await writeAdminStore((store) => {
    const category = store.categories.find((item) => item.slug === categorySlug);
    if (!category) throw new Error("category");
    const previous = editId ? store.products.find((item) => item.id === editId) : undefined;
    if (editId && !previous) throw new Error("missing");
    if (previous && text(formData, "previousUpdatedAt", 40) !== previous.updatedAt) throw new Error("stale");
    if ((previous && previous.slug !== slug) || store.products.some((item) => item.slug === slug && item.id !== editId)) throw new Error("duplicate");
    const product: AdminProduct = {
      id: previous?.id || `prod-${randomUUID()}`,
      slug,
      name,
      categorySlug,
      categoryName: category?.name || categorySlug,
      coverImage,
      galleryImages,
      shortDescription: text(formData, "shortDescription", 500),
      fullDescription: text(formData, "fullDescription", 2000),
      keyFeatures: previous?.keyFeatures || [],
      specifications: formData.has("specifications") ? specs : previous?.specifications || [],
      applicationScenarios: previous?.applicationScenarios || [],
      priceCents: Math.round((comparePrice || price) * 100),
      salePriceCents: Math.round(price * 100),
      currency: "USD",
      sku: text(formData, "sku", 100) || `CW-${slug.toUpperCase()}`,
      stock,
      moq,
      weightDimension: text(formData, "weightDimension", 220),
      shippingInfo: text(formData, "shippingInfo", 360),
      seoTitle: text(formData, "seoTitle", 180) || `${name} | COWIN`,
      seoDescription: text(formData, "seoDescription", 320),
      status,
      sortOrder,
      showOnHome: previous?.showOnHome || false,
      allowCart: formData.get("allowCart") === "on",
      allowDirectOrder: formData.get("allowDirectOrder") === "on",
      createdAt: previous?.createdAt || now,
      updatedAt: now,
    };
    return { ...store, products: previous ? store.products.map((item) => item.id === previous.id ? product : item) : [...store.products, product] };
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (["category", "missing", "stale", "duplicate"].includes(code)) return redirect(code);
    console.error("admin_product_write_unavailable");
    return redirect("save");
  }
  return redirect();
}
