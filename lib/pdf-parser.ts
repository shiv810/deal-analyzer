import {PDFParse} from 'pdf-parse';
import "pdf-parse/worker";
import OpenAI from 'openai';

const openai = new OpenAI({
  baseURL: process.env.OPENAI_BASE_URL,
  apiKey: process.env.OPENAI_API_KEY,
});

export interface ParsedPDFContent {
  text: string;
  numPages: number;
  info: Record<string, unknown>;
}

export async function parsePDF(buffer: Buffer): Promise<ParsedPDFContent> {
  try {
    const uintBuf = new Uint8Array(buffer);
    const parser = new PDFParse(uintBuf);
    const textByPages = (await parser.getText()).pages;
    return {
      text:  (await parser.getText()).text,
      numPages: textByPages.length,
      info: (await parser.getInfo()).info
    };
  } catch (error) {
    console.error('Error parsing PDF:', error);
    throw new Error('Failed to parse PDF');
  }
}

const petitionExtractionSchema = {
  type: "object",
  properties: {
    petitionNumber: {
      type: "string",
      description: "The petition, case, or application number"
    },
    title: {
      type: "string",
      description: "Title or summary of the petition"
    },
    description: {
      type: "string",
      description: "Detailed description of the petition"
    },
    submissionDate: {
      type: "string",
      description: "Date the petition was submitted (ISO format if possible)"
    },
    status: {
      type: "string",
      enum: ["pending", "approved", "denied", "withdrawn"],
      description: "Current status of the petition"
    },
    petitionType: {
      type: "string",
      enum: ["municipal", "developer-led"],
      description: "Type of rezoning petition"
    },
    typeConfidence: {
      type: "number",
      description: "Confidence score (0-1) for the petition type classification"
    },
    classificationReason: {
      type: "string",
      description: "Explanation for why this was classified as municipal or developer-led"
    },
    address: {
      type: "string",
      description: "Property address or location"
    },
    parcelId: {
      type: "string",
      description: "Parcel ID or tax ID"
    },
    jurisdiction: {
      type: "string",
      description: "City, county, or jurisdiction"
    },
    currentZoning: {
      type: "string",
      description: "Current zoning classification"
    },
    proposedZoning: {
      type: "string",
      description: "Proposed zoning classification"
    },
    lotSize: {
      type: "number",
      description: "Size of the lot in acres or square feet"
    },
    proposedUnits: {
      type: "integer",
      description: "Number of proposed units or buildings"
    },
    developerName: {
      type: "string",
      description: "Name of the developer or applicant"
    },
    developerContact: {
      type: "string",
      description: "Contact information for the developer"
    }
  },
  required: ["title", "petitionType", "typeConfidence", "classificationReason"],
  additionalProperties: false
} as const;

export async function extractPetitionInfoWithAI(text: string): Promise<Record<string, unknown>> {
  try {
    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "x-ai/grok-4.1-fast",
      messages: [
        {
          role: "system",
          content: `You are an expert at analyzing rezoning petitions and city council documents. 
Extract all relevant information from the provided text and classify whether this is a municipal-led or developer-led rezoning.

Municipal-led rezoning characteristics:
- Initiated by city/county government
- Part of comprehensive planning updates
- Multiple properties or areas affected
- Public benefit focus
- No specific developer mentioned or developer involvement is secondary

Developer-led rezoning characteristics:
- Initiated by private developer or property owner
- Specific property focus
- Commercial/residential development project
- Developer named as applicant or petitioner
- Profit-driven project

Provide high confidence scores (0.8-1.0) when clear indicators are present, and lower scores (0.4-0.7) when it's ambiguous.`
        },
        {
          role: "user",
          content: `Extract information from this document:\n\n${text.substring(0, 8000)}`
        }
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "petition_extraction",
          strict: true,
          schema: petitionExtractionSchema
        }
      }
    });

    const result = completion.choices[0].message.content;
    return JSON.parse(result || '{}');
  } catch (error) {
    console.error('Error extracting petition info with AI:', error);
    throw error;
  }
}

export function classifyDocumentType(text: string, filename: string): string {
  const lowerText = text.toLowerCase();
  const lowerFilename = filename.toLowerCase();
  
  if (lowerText.includes('agenda') || lowerFilename.includes('agenda')) {
    return 'agenda';
  }
  
  if (lowerText.includes('staff report') || lowerFilename.includes('staff')) {
    return 'staff_report';
  }
  
  if (lowerText.includes('petition') || lowerText.includes('rezoning') || 
      lowerFilename.includes('petition') || lowerFilename.includes('rezoning')) {
    return 'petition';
  }
  
  return 'petition'; // Default to petition
}
