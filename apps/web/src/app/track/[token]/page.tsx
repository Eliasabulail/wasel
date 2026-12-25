import { TrackScreen } from "@/components/screens/TrackScreen";

export default function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  return <TrackScreen params={params} />;
}
