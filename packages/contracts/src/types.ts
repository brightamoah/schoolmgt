/** Standard success envelope for single resources. */
export interface ApiResponse<T> {
  data: T;
  meta?: {
    trace_id?: string;
  };
}

export interface PageInfo {
  next_cursor: string | null;
  has_more: boolean;
  limit: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  page_info: PageInfo;
  meta?: {
    trace_id?: string;
  };
}

/** RFC 9457-style problem details with Athena's stable error code. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  code: string;
  trace_id?: string;
  errors?: Array<{
    field: string;
    code: string;
    message: string;
  }>;
}
