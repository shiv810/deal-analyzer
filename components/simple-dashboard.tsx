'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface DeveloperProfile {
  developer: string;
  specialization: string;
  transitions: Array<{ from: string; to: string; count: number }>;
  totalProjects: number;
}

interface ZoneInsight {
  zoneCode: string;
  rezoneCount: number;
  commonDestinations: string[];
  activeDevelopers: string[];
}

interface Prediction {
  fromZone: string;
  toZone: string;
  likelihood: string;
  likelyDevelopers: string[];
  reasoning: string;
}

interface PredictionResponse {
  locationAnalysis?: string;
  predictions: Prediction[];
  insights?: string;
  locationContext?: {
    found: boolean;
    address?: string;
    lat?: string;
    lon?: string;
    type?: string;
  };
}

export function SimpleDashboard() {
  const [developers, setDevelopers] = useState<DeveloperProfile[]>([]);
  const [zones, setZones] = useState<ZoneInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [predictionData, setPredictionData] = useState<PredictionResponse | null>(null);
  const [predictionLoading, setPredictionLoading] = useState(false);

  useEffect(() => {
    async function fetchData() {
      try {
        const response = await fetch('/api/petitions');
        const data = await response.json();
        const petitions = data.petitions || [];

        const devMap = new Map<string, DeveloperProfile>();
        const zoneMap = new Map<string, ZoneInsight>();

        petitions.forEach((p: { developer?: { name: string }; currentZoning?: string; proposedZoning?: string }) => {
          if (!p.currentZoning || !p.proposedZoning || !p.developer) return;

          const devName = p.developer.name;
          const from = p.currentZoning;
          const to = p.proposedZoning;

          if (!devMap.has(devName)) {
            devMap.set(devName, {
              developer: devName,
              specialization: '',
              transitions: [],
              totalProjects: 0
            });
          }
          const dev = devMap.get(devName)!;
          dev.totalProjects++;
          
          const existingTransition = dev.transitions.find(t => t.from === from && t.to === to);
          if (existingTransition) {
            existingTransition.count++;
          } else {
            dev.transitions.push({ from, to, count: 1 });
          }

          if (!zoneMap.has(from)) {
            zoneMap.set(from, {
              zoneCode: from,
              rezoneCount: 0,
              commonDestinations: [],
              activeDevelopers: []
            });
          }
          const zone = zoneMap.get(from)!;
          zone.rezoneCount++;
          if (!zone.commonDestinations.includes(to)) {
            zone.commonDestinations.push(to);
          }
          if (!zone.activeDevelopers.includes(devName)) {
            zone.activeDevelopers.push(devName);
          }
        });

        devMap.forEach(dev => {
          const mostCommon = dev.transitions.sort((a, b) => b.count - a.count)[0];
          if (mostCommon) {
            dev.specialization = `${mostCommon.from} → ${mostCommon.to}`;
          }
        });

        setDevelopers(Array.from(devMap.values()).sort((a, b) => b.totalProjects - a.totalProjects));
        setZones(Array.from(zoneMap.values()).sort((a, b) => b.rezoneCount - a.rezoneCount));
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const handlePredict = async () => {
    if (!query.trim()) return;
    
    setPredictionLoading(true);
    try {
      const response = await fetch('/api/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parcelInfo: query })
      });
      
      const data = await response.json();
      setPredictionData(data);
    } catch (error) {
      console.error('Prediction error:', error);
    } finally {
      setPredictionLoading(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64"><p className="text-gray-500">Loading...</p></div>;
  }

  return (
    <div className="space-y-6">
      {/* AI Predictions */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-2xl font-bold mb-4">Ask: What Could Be Rezoned Next?</h2>
        <div className="flex gap-2">
          <Input
            placeholder="e.g., 'N1-B zones near downtown Charlotte'"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handlePredict()}
          />
          <Button onClick={handlePredict} disabled={predictionLoading}>
            {predictionLoading ? 'Analyzing...' : 'Predict'}
          </Button>
        </div>
        
        {predictionData && (
          <div className="mt-4 space-y-3">
            {predictionData.locationContext?.found && (
              <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded mb-3">
                <p className="font-semibold text-green-800 mb-1">Location Found</p>
                <p className="text-sm text-green-700">{predictionData.locationContext.address}</p>
              </div>
            )}
            
            {predictionData.locationAnalysis && (
              <div className="bg-gray-50 border-l-4 border-gray-400 p-4 rounded">
                <p className="text-sm text-gray-800">{predictionData.locationAnalysis}</p>
              </div>
            )}
            
            {predictionData.predictions && predictionData.predictions.map((pred, idx) => (
              <div key={idx} className="border-l-4 border-blue-500 bg-blue-50 p-4 rounded">
                <div className="mb-2">
                  <span className="font-semibold text-lg">{pred.fromZone} → {pred.toZone}</span>
                  <span className={`ml-2 text-xs px-2 py-1 rounded ${
                    pred.likelihood === 'high' ? 'bg-green-200 text-green-800' :
                    pred.likelihood === 'medium' ? 'bg-yellow-200 text-yellow-800' :
                    'bg-gray-200 text-gray-800'
                  }`}>
                    {pred.likelihood}
                  </span>
                </div>
                <p className="text-sm mb-2">{pred.reasoning}</p>
                <p className="text-xs text-gray-600"><strong>Likely developers:</strong> {pred.likelyDevelopers.join(', ')}</p>
              </div>
            ))}
            
            {predictionData.insights && (
              <div className="bg-orange-50 border-l-4 border-orange-500 p-4 rounded">
                <p className="font-semibold text-orange-800 mb-1">Market Insights</p>
                <p className="text-sm text-orange-700">{predictionData.insights}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Developer Insights */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-2xl font-bold mb-4">Developer Specializations</h2>
        {developers.length === 0 ? (
          <p className="text-center text-gray-500 py-8">No data yet</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="text-left py-3 px-4 font-semibold">Developer</th>
                <th className="text-left py-3 px-4 font-semibold">Specialization</th>
                <th className="text-right py-3 px-4 font-semibold">Projects</th>
              </tr>
            </thead>
            <tbody>
              {developers.map((dev, idx) => (
                <tr key={idx} className="border-b hover:bg-gray-50">
                  <td className="py-3 px-4 font-medium">{dev.developer}</td>
                  <td className="py-3 px-4">{dev.specialization}</td>
                  <td className="py-3 px-4 text-right">{dev.totalProjects}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Zone Insights */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-2xl font-bold mb-4">High-Activity Zones</h2>
        {zones.length === 0 ? (
          <p className="text-center text-gray-500 py-8">No data yet</p>
        ) : (
          <div className="space-y-4">
            {zones.map((zone, idx) => (
              <div key={idx} className="border rounded-lg p-4 hover:bg-gray-50">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="text-lg font-semibold">{zone.zoneCode}</h3>
                  <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-sm">
                    {zone.rezoneCount} petitions
                  </span>
                </div>
                <p className="text-sm text-gray-700 mb-1">
                  <strong>Common transitions:</strong> {zone.commonDestinations.join(', ')}
                </p>
                <p className="text-sm text-gray-600">
                  <strong>Active developers:</strong> {zone.activeDevelopers.join(', ')}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
