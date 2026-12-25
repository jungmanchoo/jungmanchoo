export type Db = { query: (sql: string, values?: unknown[]) => Promise<{ rows: any[] }> };
