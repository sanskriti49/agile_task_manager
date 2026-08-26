const rawUrl = (import.meta.env.VITE_API_URL || "http://localhost:5000").trim();

const cleanUrl = rawUrl.replace(/\/+$/, "").replace(/\/api$/, "");

export const API_URL = cleanUrl;
export const API_BASE = `${cleanUrl}/api`;
