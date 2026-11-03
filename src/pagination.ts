export interface PageMeta {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** One page of results. Iterate the page's `data`, or use `for await` on the list call to walk every page. */
export class Page<T> {
  constructor(
    readonly data: T[],
    readonly meta: PageMeta,
    private readonly fetchPage: (page: number) => Promise<Page<T>>,
  ) {}

  hasNextPage(): boolean {
    return this.meta.page < this.meta.totalPages;
  }

  nextPage(): Promise<Page<T>> {
    if (!this.hasNextPage()) throw new Error('There is no next page');
    return this.fetchPage(this.meta.page + 1);
  }
}

/** A promise of the first page that can also be iterated to walk every item on every page. */
export type PageList<T> = Promise<Page<T>> & AsyncIterable<T>;

export function paginate<T>(fetchPage: (page: number) => Promise<Page<T>>, firstPage = 1): PageList<T> {
  const first = fetchPage(firstPage);
  const iterator = async function* (): AsyncGenerator<T> {
    let page = await first;
    for (;;) {
      yield* page.data;
      if (!page.hasNextPage()) return;
      page = await page.nextPage();
    }
  };
  return Object.assign(first, { [Symbol.asyncIterator]: iterator }) as PageList<T>;
}

/** Turns either list shape the API uses (`limit` or `pageSize`) into one. */
export function toMeta(raw: { total?: number; page?: number; limit?: number; pageSize?: number; totalPages?: number } | undefined, count: number): PageMeta {
  const total = raw?.total ?? count;
  const pageSize = raw?.pageSize ?? raw?.limit ?? (count || 1);
  return { total, page: raw?.page ?? 1, pageSize, totalPages: raw?.totalPages ?? (Math.max(1, Math.ceil(total / pageSize)) || 1) };
}
