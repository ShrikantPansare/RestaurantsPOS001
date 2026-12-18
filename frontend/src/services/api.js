
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  // Do not force Content-Type globally.
  // Axios will automatically handle JSON and FormData.
});

// Automatically attach normal login token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");

  config.headers = config.headers || {};

  if (!config.headers.Authorization && token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// Sales API requests use the separate sales token
export const salesApi = {
  get(url, config = {}) {
    const token = sessionStorage.getItem("sales_access_token");

    return api.get(url, {
      ...config,
      headers: {
        ...config.headers,
        Authorization: token ? `Bearer ${token}` : "",
      },
    });
  },

  post(url, data, config = {}) {
    const token = sessionStorage.getItem("sales_access_token");

    return api.post(url, data, {
      ...config,
      headers: {
        ...config.headers,
        Authorization: token ? `Bearer ${token}` : "",
      },
    });
  },
};

export default api;

