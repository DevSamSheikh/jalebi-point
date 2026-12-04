export type ProductFormState = {
  status: "idle" | "success" | "error";
  message: string;
};

export type ProductActionResult =
  | { ok: true; message: string }
  | { ok: false; message: string };
