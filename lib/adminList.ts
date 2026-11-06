export type AdminListQuery = {
  page: number;
  pageSize: number;
  search: string;
  country: string;
  channel: string;
  quality: string;
  classification: string;
  status: string;
  range: string;
  start: string;
  end: string;
  sort: string;
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export function parseAdminListQuery(params: Record<string, string | string[] | undefined>, defaultPageSize = 20): AdminListQuery {
  const size = Number(first(params.pageSize));
  const page = Number(first(params.page));
  return {
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    pageSize: [10, 20, 25, 50, 100].includes(size) ? size : defaultPageSize,
    search: first(params.search).trim().slice(0, 120),
    country: first(params.country).trim().slice(0, 80),
    channel: first(params.channel).trim().slice(0, 80),
    quality: first(params.quality).trim().slice(0, 40),
    classification: first(params.classification).trim().slice(0, 40),
    status: first(params.status).trim().slice(0, 40),
    range: first(params.range).trim().slice(0, 40),
    start: first(params.start).trim().slice(0, 10),
    end: first(params.end).trim().slice(0, 10),
    sort: first(params.sort).trim().slice(0, 40),
  };
}

export function paginate<T>(items: T[], query: AdminListQuery) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / query.pageSize));
  const page = Math.min(query.page, pages);
  return { items: items.slice((page - 1) * query.pageSize, page * query.pageSize), page, pages, total };
}

export function queryString(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== "" && value !== 1) params.set(key, String(value));
  });
  const result = params.toString();
  return result ? `?${result}` : "";
}
