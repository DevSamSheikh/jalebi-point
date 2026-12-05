"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  PackageOpen,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { useOnlineStatus } from "@/components/offline-banner";
import { ProductCard } from "@/components/products/product-card";
import { useShopSettings } from "@/components/shop-settings-provider";
import { ProductFormDialog } from "@/components/products/product-form-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { deleteProduct, setProductActive } from "@/lib/products/actions";
import { syncNow } from "@/lib/db/sync";
import { productDisplayName } from "@/lib/products/format";
import type { Product } from "@/lib/supabase/database.types";

type ProductsClientProps = {
  products: Product[];
  loadError: string | null;
};

export function ProductsClient({ products, loadError }: ProductsClientProps) {
  const { language, t } = useTranslation();
  const { currencySymbol } = useShopSettings();
  const isOnline = useOnlineStatus();
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingToggleId, setPendingToggleId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const activeCount = products.filter((product) => product.is_active).length;

  useEffect(() => {
    if (!successMessage) {
      return;
    }

    const timer = window.setTimeout(() => setSuccessMessage(null), 4000);

    return () => window.clearTimeout(timer);
  }, [successMessage]);

  function openAddDialog() {
    if (!isOnline) {
      setActionError(t("sync.internetRequired"));
      return;
    }

    setEditingProduct(null);
    setActionError(null);
    setFormOpen(true);
  }

  function openEditDialog(product: Product) {
    if (!isOnline) {
      setActionError(t("sync.internetRequired"));
      return;
    }

    setEditingProduct(product);
    setActionError(null);
    setFormOpen(true);
  }

  function closeFormDialog() {
    setFormOpen(false);
    setEditingProduct(null);
  }

  function handleSaved(message: string) {
    closeFormDialog();
    setActionError(null);
    setSuccessMessage(message);
    void syncNow();
  }

  async function handleToggle(product: Product) {
    if (pendingToggleId !== null) {
      return;
    }

    if (!isOnline) {
      setActionError(t("sync.internetRequired"));
      return;
    }

    setPendingToggleId(product.id);
    setActionError(null);

    const result = await setProductActive(product.id, !product.is_active);

    setPendingToggleId(null);

    if (result.ok) {
      void syncNow();
      setSuccessMessage(result.message);
    } else {
      setActionError(result.message);
    }
  }

  async function handleDelete() {
    if (!deleteTarget || isDeleting) {
      return;
    }

    if (!isOnline) {
      setDeleteError(t("sync.internetRequired"));
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);

    const result = await deleteProduct(deleteTarget.id);

    setIsDeleting(false);

    if (result.ok) {
      void syncNow();
      setDeleteTarget(null);
      setActionError(null);
      setSuccessMessage(result.message);
    } else {
      setDeleteError(result.message);
    }
  }

  return (
    <article className="mx-auto w-full max-w-7xl">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
            <span className="size-1.5 rounded-full bg-orange-500" />
            {t("products.badge")}
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
            {t("products.title")}
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
            {t("products.subtitle", { currency: currencySymbol })}
          </p>
        </div>

        <Button
          type="button"
          onClick={openAddDialog}
          className="h-12 w-full shrink-0 gap-2 rounded-lg bg-orange-700 px-4 text-base font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
        >
          <Plus className="size-5" aria-hidden="true" />
          {t("products.add")}
        </Button>
      </header>

      {loadError ? (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 px-5 py-8 text-center sm:px-8">
          <span className="mx-auto flex size-12 items-center justify-center rounded-lg bg-red-100 text-red-700">
            <AlertCircle className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-stone-900">
            {t("products.loadError")}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-600">
            {translateServerMessage(loadError, t)}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.refresh()}
            className="mt-5 h-11 gap-2 rounded-lg border-red-200 bg-white text-sm font-bold text-red-700 hover:bg-red-50"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {t("products.tryAgain")}
          </Button>
        </div>
      ) : products.length === 0 ? (
        <div className="mt-6 rounded-xl border-2 border-dashed border-orange-200 bg-white/70 px-6 py-14 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-xl bg-orange-100 text-orange-700 ring-1 ring-orange-200">
            <PackageOpen className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mt-5 text-xl font-extrabold tracking-tight text-stone-900">
            {t("products.emptyTitle")}
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-stone-500">
            {t("products.emptyHint")}
          </p>
          <Button
            type="button"
            onClick={openAddDialog}
            className="mt-6 h-12 gap-2 rounded-lg bg-orange-700 px-4 text-base font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800"
          >
            <Plus className="size-5" aria-hidden="true" />
            {t("products.add")}
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-stone-600">
            <span>
              {t(
                products.length === 1
                  ? "products.countOne"
                  : "products.countMany",
                { count: products.length },
              )}
            </span>
            <span className="text-stone-300" aria-hidden="true">
              •
            </span>
            <span>
              {t("products.activeCount", { count: activeCount })}
            </span>
          </div>

          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isToggling={pendingToggleId === product.id}
                toggleDisabled={pendingToggleId !== null}
                onEdit={openEditDialog}
                onDelete={(selected) => {
                  setDeleteError(null);
                  setDeleteTarget(selected);
                }}
                onToggle={handleToggle}
              />
            ))}
          </div>
        </>
      )}

      {formOpen ? (
        <ProductFormDialog
          product={editingProduct}
          onClose={closeFormDialog}
          onSaved={handleSaved}
        />
      ) : null}

      <div className="pointer-events-none fixed inset-x-4 bottom-32 z-40 flex flex-col items-center gap-2 sm:inset-x-auto sm:inset-e-6 sm:bottom-28 sm:items-end">
        {successMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="flex w-full max-w-md items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 font-semibold text-emerald-800 shadow-[0_18px_50px_-20px_rgba(6,78,59,0.45)]"
          >
            <CheckCircle2
              className="mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <span>{translateServerMessage(successMessage, t)}</span>
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            aria-live="polite"
            className="flex w-full max-w-md items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800 shadow-[0_18px_50px_-20px_rgba(127,29,29,0.45)]"
          >
            <AlertCircle
              className="mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <span>{translateServerMessage(actionError, t)}</span>
          </div>
        ) : null}
      </div>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isDeleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 className="size-5" aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              {t("products.deleteTitle", {
                name: deleteTarget
                  ? productDisplayName(deleteTarget, language)
                  : t("products.deleteThis"),
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("products.deleteBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 text-red-800"
            >
              {translateServerMessage(deleteError, t)}
            </p>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isDeleting}
              className="h-11 w-full rounded-lg border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
              className="h-11 w-full gap-2 rounded-lg text-sm font-bold sm:w-auto"
            >
              {isDeleting ? (
                <Loader2
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Trash2 className="size-4" aria-hidden="true" />
              )}
              {isDeleting
                ? t("products.deleting")
                : t("products.deleteAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}
