import axios, { AxiosError } from "axios";
import { UninterceptedApiError } from "@/types/api";
import { apiErrorMessage } from "@/lib/api-error";
import { getTemplateScope, TEMPLATE_HEADER, usesTemplateScope } from "@/lib/template-scope";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL_DEV || "http://localhost:3000",
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const templateId = getTemplateScope();
  if (templateId && usesTemplateScope(config.url)) config.headers.set(TEMPLATE_HEADER, templateId);
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<UninterceptedApiError>) => {
    const message = apiErrorMessage(
      error,
      "Permintaan tidak dapat diproses. Silakan coba lagi.",
    );
    error.message = message;
    if (error.response?.data && typeof error.response.data === "object") {
      error.response.data.error = message;
      error.response.data.message = message;
      delete error.response.data.code;
      delete error.response.data.requestId;
    }
    return Promise.reject(error);
  },
);

export default api;
