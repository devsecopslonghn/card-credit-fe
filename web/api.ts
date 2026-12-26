export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      ...(options?.body instanceof FormData
        ? {}
        : { "content-type": "application/json" }),
      ...options?.headers,
    },
  }).catch(() => {
    throw new Error("Mất kết nối. Kiểm tra mạng rồi thử lại.");
  });
  const value = await response.json().catch(() => {
    throw new Error(response.status === 413 ? "Tệp quá lớn." : "Máy chủ chưa phản hồi đúng. Vui lòng thử lại.");
  });
  if (!response.ok)
    throw new Error(value.message || "Không xử lý được yêu cầu");
  return value as T;
}
export const post = <T>(path: string, value: unknown = {}) =>
  api<T>(path, { method: "POST", body: JSON.stringify(value) });
