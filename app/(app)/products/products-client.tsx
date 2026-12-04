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
import { deleteProduct, setProductActive } from "@/lib/products/actions";
import { createClient } from "@/lib/supabase/client";
import type { Product } from "@/lib/supabase/database.types";

type ProductsClientProps = {
  products: Product[];
  loadError: string | null;
};

export function ProductsClient({ products, loadError }: ProductsClientProps) {
  const { currencySymbol } = useShopSettings();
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

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("products-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => {
          router.refresh();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router]);

  function openAddDialog() {
    setEditingProduct(null);
    setActionError(null);
    setFormOpen(true);
  }

  function openEditDialog(product: Product) {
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
  }

  async function handleToggle(product: Product) {
    if (pendingToggleId !== null) {
      return;
    }

    setPendingToggleId(product.id);
    setActionError(null);

    const result = await setProductActive(product.id, !product.is_active);

    setPendingToggleId(null);

    if (result.ok) {
      setSuccessMessage(result.message);
    } else {
      setActionError(result.message);
    }
  }

  async function handleDelete() {
    if (!deleteTarget || isDeleting) {
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);

    const result = await deleteProduct(deleteTarget.id);

    setIsDeleting(false);

    if (result.ok) {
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
            Shop menu
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
            Products
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
            Manage the sweets, prices in {currencySymbol}, and what is
            available at the counter today.
          </p>
        </div>

        <Button
          type="button"
          onClick={openAddDialog}
          className="h-12 w-full shrink-0 gap-2 rounded-xl bg-orange-700 px-5 text-base font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
        >
          <Plus className="size-5" aria-hidden="true" />
          Add Product
        </Button>
      </header>

      {loadError ? (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-8 text-center sm:px-8">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-red-100 text-red-700">
            <AlertCircle className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-stone-900">
            Products could not load
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-600">
            {loadError}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.refresh()}
            className="mt-5 h-11 gap-2 rounded-xl border-red-200 bg-white text-sm font-bold text-red-700 hover:bg-red-50"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : products.length === 0 ? (
        <div className="mt-6 rounded-2xl border-2 border-dashed border-orange-200 bg-white/70 px-6 py-14 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-orange-100 text-orange-700 ring-1 ring-orange-200">
            <PackageOpen className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mt-5 text-xl font-extrabold tracking-tight text-stone-900">
            No products yet
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-stone-500">
            Add your first sweet with its price per kilogram or per plate. It
            will appear here for the counter.
          </p>
          <Button
            type="button"
            onClick={openAddDialog}
            className="mt-6 h-12 gap-2 rounded-xl bg-orange-700 px-5 text-base font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800"
          >
            <Plus className="size-5" aria-hidden="true" />
            Add Product
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-stone-600">
            <span>
              {products.length} {products.length === 1 ? "product" : "products"}
            </span>
            <span className="text-stone-300" aria-hidden="true">
              •
            </span>
            <span>{activeCount} active</span>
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

      <div className="pointer-events-none fixed inset-x-4 bottom-32 z-40 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-28 sm:items-end">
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
            <span>{successMessage}</span>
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
            <span>{actionError}</span>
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
              Delete {deleteTarget?.name ?? "this product"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the product from the menu. Orders that
              already used it keep their own saved product name and price.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 text-red-800"
            >
              {deleteError}
            </p>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isDeleting}
              className="h-11 w-full rounded-xl border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
              className="h-11 w-full gap-2 rounded-xl text-sm font-bold sm:w-auto"
            >
              {isDeleting ? (
                <Loader2
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Trash2 className="size-4" aria-hidden="true" />
              )}
              {isDeleting ? "Deleting..." : "Delete product"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}
