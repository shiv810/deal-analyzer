import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import OpenAI from 'openai';

const openai = new OpenAI({
    baseURL: process.env.OPENAI_BASE_URL,
    apiKey: process.env.OPENAI_API_KEY,
});

async function getLocationContext(query: string) {
  try {
    const geocodeUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`;
    const geocodeResponse = await fetch(geocodeUrl, {
      headers: { 'User-Agent': 'DealAnalyzer/1.0' }
    });
    const geocodeData = await geocodeResponse.json();
    
    if (geocodeData && geocodeData.length > 0) {
      const location = geocodeData[0];
      return {
        address: location.display_name,
        lat: location.lat,
        lon: location.lon,
        type: location.type,
        found: true
      };
    }
  } catch (error) {
    console.error('Geocoding error:', error);
  }
  return { found: false };
}

export async function POST(request: Request) {
  try {
    const { parcelInfo } = await request.json();
    const locationContext = await getLocationContext(parcelInfo);
    const allPetitions = await prisma.petition.findMany({
      include: { developer: true },
      where: {
        currentZoning: { not: null },
        proposedZoning: { not: null }
      }
    });
    const transitions: Record<string, { to: string[]; developers: string[]; addresses: string[] }> = {};
    const jurisdictionData: Record<string, { zones: string[]; developers: string[] }> = {};
    allPetitions.forEach(p => {
      const from = p.currentZoning!;
      const jurisdiction = p.jurisdiction || 'Unknown';
      
      if (!transitions[from]) {
        transitions[from] = { to: [], developers: [], addresses: [] };
      }
      if (!transitions[from].to.includes(p.proposedZoning!)) {
        transitions[from].to.push(p.proposedZoning!);
      }
      if (p.developer && !transitions[from].developers.includes(p.developer.name)) {
        transitions[from].developers.push(p.developer.name);
      }
      if (p.address && !transitions[from].addresses.includes(p.address)) {
        transitions[from].addresses.push(p.address);
      }
      
      if (!jurisdictionData[jurisdiction]) {
        jurisdictionData[jurisdiction] = { zones: [], developers: [] };
      }
      if (!jurisdictionData[jurisdiction].zones.includes(from)) {
        jurisdictionData[jurisdiction].zones.push(from);
      }
      if (p.developer && !jurisdictionData[jurisdiction].developers.includes(p.developer.name)) {
        jurisdictionData[jurisdiction].developers.push(p.developer.name);
      }
    });
    
    const prompt = `You are a real estate development and zoning expert. Analyze the user's query and historical data to provide actionable insights.

User Query: "${parcelInfo}"

${locationContext.found ? `
Location Context:
- Address: ${locationContext.address}
- Type: ${locationContext.type}
- Coordinates: ${locationContext.lat}, ${locationContext.lon}
` : ''}

Historical Zoning Transition Patterns:
${JSON.stringify(transitions, null, 2)}

Jurisdiction Data:
${JSON.stringify(jurisdictionData, null, 2)}

Task: Provide detailed analysis and predictions based on:
1. If the query mentions a location, identify nearby zones and likely transitions
2. Match historical patterns to predict rezoning potential
3. Identify which developers are most active in similar areas/zones
4. Provide specific, actionable predictions

Return JSON:
{
  "locationAnalysis": "brief analysis of the location context if applicable",
  "predictions": [
    {
      "fromZone": "zone code",
      "toZone": "likely destination",
      "likelihood": "high/medium/low",
      "likelyDevelopers": ["developer names"],
      "reasoning": "detailed explanation based on historical patterns"
    }
  ],
  "insights": "overall market insights and recommendations"
}`;

    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "x-ai/grok-4.1-fast",
      messages: [
        {
          role: "system",
          content: "You are an expert in real estate development, zoning analysis, and market prediction. Provide detailed, data-driven insights."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      response_format: { type: "json_object" }
    });

    const result = JSON.parse(completion.choices[0].message.content || '{}');
    return NextResponse.json({ ...result, locationContext });
    
  } catch (error) {
    console.error('Prediction error:', error);
    return NextResponse.json(
      { error: 'Failed to generate predictions' },
      { status: 500 }
    );
  }
}
