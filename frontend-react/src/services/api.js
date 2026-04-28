const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";
const API_KEY = import.meta.env.VITE_BHARATSHIELD_API_KEY || "bharatshield-demo-key";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", "X-API-Key": API_KEY, ...(options.headers || {}) },
    ...options,
  });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.json();
}

export function fetchSummary() {
  return request("/api/dashboard/summary");
}

export function scoreTransaction(payload) {
  return request("/api/transactions/score", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function checkScam(payload) {
  return request("/api/humo-bot/check", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function federatedUpdate(payload) {
  return request("/api/federated/update", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
