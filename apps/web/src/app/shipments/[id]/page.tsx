import { ShipmentScreen } from "@/components/screens/ShipmentScreen";

export default function ShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  return <ShipmentScreen params={params} />;
}
