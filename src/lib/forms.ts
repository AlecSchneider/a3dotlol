export const loadFormClient = () => import("./form-client");

export function preloadFormClient() {
  // Focus is speculative. Submit imports again and handles any failure.
  void loadFormClient().catch(() => undefined);
}

export function readFormString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
