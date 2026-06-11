const API_BASE = 'http://localhost:3001';

async function request(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const errorData = await res.json().catch(() => null);
    const message = errorData?.error || `請求失敗 (${res.status})`;
    throw new Error(message);
  }
  return res.json();
}

export async function fetchImages(weekStart) {
  return request(`${API_BASE}/api/images?week=${encodeURIComponent(weekStart)}`);
}

export async function uploadImage(file, date) {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('date', date);
  return request(`${API_BASE}/api/images`, {
    method: 'POST',
    body: formData,
  });
}

export async function deleteImage(id) {
  return request(`${API_BASE}/api/images/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function deleteImagesByDate(date) {
  return request(`${API_BASE}/api/images?date=${encodeURIComponent(date)}`, {
    method: 'DELETE',
  });
}

export async function analyzeImage(id) {
  return request(`${API_BASE}/api/analyze/${encodeURIComponent(id)}`, {
    method: 'POST',
  });
}

export async function updateKeywords(id, keywords) {
  return request(`${API_BASE}/api/images/${encodeURIComponent(id)}/keywords`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keywords }),
  });
}

export async function updateImageMetadata(id, data) {
  return request(`${API_BASE}/api/images/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}


export async function fetchNote(weekStart) {
  return request(`${API_BASE}/api/notes?week=${encodeURIComponent(weekStart)}`);
}

export async function saveNote(weekStart, content) {
  return request(`${API_BASE}/api/notes`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ weekStart, content }),
  });
}

export async function fetchSettings() {
  return request(`${API_BASE}/api/settings`);
}

export async function updateSettings(settings) {
  return request(`${API_BASE}/api/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
}

export async function fetchSummary(weekStart) {
  return request(`${API_BASE}/api/summary?week=${encodeURIComponent(weekStart)}`);
}

export async function testConnection(data) {
  return request(`${API_BASE}/api/test-connection`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}
