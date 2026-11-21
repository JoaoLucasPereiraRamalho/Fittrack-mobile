import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  anamnesisCurrent,
  anamnesisSave,
  bodyMeasurementsCreate,
  bodyMeasurementsListMine,
  type AnamnesisCurrent200,
  type AnamnesisSaveBody,
  type BodyMeasurementsCreateBody,
  type BodyMeasurementsListMine200,
} from "@/api/generated/fittrack";

export type Anamnesis = NonNullable<AnamnesisCurrent200["data"]>;
export type BodyMeasurement = BodyMeasurementsListMine200["data"][number];

export const healthKeys = {
  all: ["health"] as const,
  anamnesis: () => [...healthKeys.all, "anamnesis"] as const,
  measurements: () => [...healthKeys.all, "measurements"] as const,
};

export function useAnamnesis() {
  return useQuery({
    queryKey: healthKeys.anamnesis(),
    queryFn: async () => (await anamnesisCurrent()).data,
  });
}

export function useSaveAnamnesis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: AnamnesisSaveBody) => (await anamnesisSave(body)).data,
    onSuccess: (saved) => queryClient.setQueryData(healthKeys.anamnesis(), saved),
  });
}

export function useBodyMeasurements() {
  return useInfiniteQuery({
    queryKey: healthKeys.measurements(),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      bodyMeasurementsListMine({ limit: 20, ...(pageParam && { cursor: pageParam }) }),
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : null),
  });
}

export function useCreateBodyMeasurement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: BodyMeasurementsCreateBody) =>
      (await bodyMeasurementsCreate(body)).data,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: healthKeys.measurements() }),
  });
}
