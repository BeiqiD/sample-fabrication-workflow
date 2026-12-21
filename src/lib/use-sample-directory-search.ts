import { useEffect, useRef, useState, type ChangeEvent, type CompositionEvent } from "react";
import { useSearchParams } from "react-router-dom";

function queryParams(current: URLSearchParams, query: string) {
  const next = new URLSearchParams(current);
  if (query) next.set("q", query); else next.delete("q");
  next.delete("page");
  return next;
}

export function useSampleDirectorySearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(requestedQuery);
  const [composing, setComposing] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(requestedQuery);
  }, [requestedQuery]);

  useEffect(() => {
    const normalized = query.trim();
    if (composing || normalized === requestedQuery) return;
    const timeout = window.setTimeout(() => {
      setSearchParams(queryParams(searchParams, normalized), { replace: true });
    }, 180);
    return () => window.clearTimeout(timeout);
  }, [composing, query, requestedQuery, searchParams, setSearchParams]);

  function clearSearch() {
    setQuery("");
    setSearchParams(queryParams(searchParams, ""), { replace: true });
    input.current?.focus();
  }

  return {
    searchParams, setSearchParams, requestedQuery, clearSearch,
    field: {
      ref: input,
      value: query,
      onChange: (event: ChangeEvent<HTMLInputElement>) => setQuery(event.currentTarget.value),
      onCompositionStart: () => setComposing(true),
      onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => {
        setQuery(event.currentTarget.value);
        setComposing(false);
      },
    },
  };
}
