import { DriverDetailScreen } from "@/components/screens/DriverDetailScreen";

export default function DriverDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return <DriverDetailScreen params={params} />;
}
