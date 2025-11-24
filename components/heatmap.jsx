"use client";

export const staticHeatmapData = [
  {
    id: 1,
    latitude: 27.7172,
    longitude: 85.3240,
    total_count: 120,
    location_name: "Thamel",
    last_scanned_at: "2025-02-10T14:23:00Z",
  },
  {
    id: 2,
    latitude: 27.7033,
    longitude: 85.3070,
    total_count: 75,
    location_name: "Patan Durbar Square",
    last_scanned_at: "2025-02-11T10:11:00Z",
  },
  {
    id: 3,
    latitude: 27.6710,
    longitude: 85.4298,
    total_count: 45,
    location_name: "Bhaktapur",
    last_scanned_at: "2025-02-09T08:55:00Z",
  }
];

export default function HeatmapPage() {
  return (
    <div className="p-5">
      <h1 className="text-xl font-bold">Static Heatmap Data</h1>
      <pre className="bg-gray-200 p-4 rounded mt-4">
        {JSON.stringify(staticHeatmapData, null, 2)}
      </pre>
    </div>
  );
}