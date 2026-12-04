export function getSafeNextPath(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const path = value.trim();

  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.startsWith("/login") ||
    path.includes("\\")
  ) {
    return null;
  }

  return path;
}
