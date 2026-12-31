import { useSearchParams } from 'react-router-dom';

/** Keeps the open tab in the address (?tab=…), so links and the back button return to it. */
export function useUrlTab(fallback: string) {
  const [params, setParams] = useSearchParams();
  return {
    value: params.get('tab') ?? fallback,
    onChange: (tab: string) => setParams({ tab }, { replace: true }),
  };
}
