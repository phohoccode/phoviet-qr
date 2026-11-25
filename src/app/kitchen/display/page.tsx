import { KitchenDisplayView } from '@/components/kitchen/KitchenDisplayView';
import { parseKitchenStationParam } from '@/lib/orders/station';

export const dynamic = 'force-dynamic';

export default async function KitchenDisplayPage({
  searchParams,
}: {
  searchParams?: Promise<{ station?: string | string[] }>;
}) {
  const resolved = searchParams ? await searchParams : undefined;
  const rawStation = Array.isArray(resolved?.station)
    ? resolved.station[0]
    : resolved?.station;
  const initialStation = parseKitchenStationParam(rawStation);

  return <KitchenDisplayView initialStation={initialStation} />;
}
