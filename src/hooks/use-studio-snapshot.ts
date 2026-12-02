"use client";

import { useMemo } from "react";
import { deriveStudioSnapshot } from "../engines/studio-engine";
import { useStudioStore } from "../store/studio-store";

/** React hook that subscribes to the shared state and derives all Studio readouts. */
export function useStudioSnapshot() {
  const configuration = useStudioStore((state) => state.configuration);
  const estimatedUsage = useStudioStore((state) => state.estimatedUsage);
  const requestsPerMonth = useStudioStore((state) => state.requestsPerMonth);

  return useMemo(
    () => deriveStudioSnapshot({ configuration, estimatedUsage, requestsPerMonth }),
    [configuration, estimatedUsage, requestsPerMonth],
  );
}
