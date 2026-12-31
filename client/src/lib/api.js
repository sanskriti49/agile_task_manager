import { useAuthStore } from "../store/useAuthStore";

// Set but empty means "the site this page came from", as when nginx proxies the API.
const origin = (import.meta.env.VITE_API_URL ?? "http://localhost:5000")
	.trim()
	.replace(/\/+$/, "")
	.replace(/\/api$/, "");

export const API_ORIGIN = origin;

const request = async (method, path, body) => {
	const { token, logout } = useAuthStore.getState();
	let res;
	try {
		res = await fetch(`${origin}/api${path}`, {
			method,
			headers: {
				...(body !== undefined && { "Content-Type": "application/json" }),
				...(token && { Authorization: `Bearer ${token}` }),
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		});
	} catch {
		throw new Error("Can't reach the server. Check your connection and try again.");
	}

	const data = await res.json().catch(() => null);
	if (!res.ok) {
		// A session that has run out sends you to sign in; a wrong password does not.
		if (res.status === 401 && token) logout();
		const error = new Error(data?.message || `Request failed (${res.status})`);
		error.status = res.status;
		throw error;
	}
	return data;
};

export const api = {
	get: (path) => request("GET", path),
	post: (path, body = {}) => request("POST", path, body),
	patch: (path, body = {}) => request("PATCH", path, body),
	put: (path, body = {}) => request("PUT", path, body),
	del: (path) => request("DELETE", path),
};

/** File links are absolute for S3 and relative when the API stores files itself. */
export const fileUrl = (url) => (url.startsWith("/") ? `${origin}${url}` : url);

/** Save a file from the API. A plain link could not carry the sign-in header. */
export const download = async (path, fileName) => {
	const res = await fetch(`${origin}/api${path}`, {
		headers: { Authorization: `Bearer ${useAuthStore.getState().token}` },
	});
	if (!res.ok) throw new Error("The download failed. Try again.");
	const url = URL.createObjectURL(await res.blob());
	const link = Object.assign(document.createElement("a"), { href: url, download: fileName });
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
