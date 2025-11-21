import { NextRequest, NextResponse } from 'next/server';
import { mkdir } from 'fs/promises';
import { join } from 'path';
import { prisma } from '@/lib/prisma';
import { parsePDF, extractPetitionInfoWithAI, classifyDocumentType } from '@/lib/pdf-parser';
import OpenAI from 'openai';

const openai = new OpenAI({
    baseURL: process.env.OPENAI_BASE_URL,
    apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const files = formData.getAll('files') as File[];

        if (!files || files.length === 0) {
            return NextResponse.json(
                { error: 'No files uploaded' },
                { status: 400 }
            );
        }

        const uploadDir = join(process.cwd(), 'uploads');
        await mkdir(uploadDir, { recursive: true });

        const results = [];

        for (const file of files) {
            const bytes = await file.arrayBuffer();
            const buffer = Buffer.from(bytes);
            const pdfContent = await parsePDF(buffer);
            const documentType = classifyDocumentType(pdfContent.text, file.name);
            const document = await prisma.document.create({
                data: {
                    filename: file.name,
                    originalName: file.name,
                    fileSize: file.size,
                    mimeType: file.type,
                    textContent: pdfContent.text,
                    documentType,
                    status: 'processing'
                }
            });

            processDocument(document.id, pdfContent.text).catch(console.error);
            results.push({
                id: document.id,
                filename: file.name,
                status: 'processing'
            });
        }

        return NextResponse.json({
            success: true,
            files: results
        });

    } catch (error) {
        console.error('Upload error:', error);
        return NextResponse.json(
            { error: 'Failed to process upload' },
            { status: 500 }
        );
    }
}

async function normalizeExtractedData(extractedInfo: Record<string, unknown>): Promise<Record<string, unknown>> {
    const allPetitions = await prisma.petition.findMany({
        include: { developer: true }
    });
    
    const existingDevelopers = await prisma.developer.findMany();
    
    const normalizationPrompt = `You are a data normalization expert. Given the following extracted petition data and existing records, normalize the data to match existing entries when they refer to the same entity.

Extracted Data:
${JSON.stringify(extractedInfo, null, 2)}

Existing Developers:
${existingDevelopers.map(d => d.name).join(', ')}

Existing Jurisdictions:
${[...new Set(allPetitions.map(p => p.jurisdiction).filter(Boolean))].join(', ')}

Existing Zoning Codes:
Current: ${[...new Set(allPetitions.map(p => p.currentZoning).filter(Boolean))].join(', ')}
Proposed: ${[...new Set(allPetitions.map(p => p.proposedZoning).filter(Boolean))].join(', ')}

Task: Normalize the extracted data by:
1. Matching developer names to existing developers (e.g., "EB Properties, LLC" and "EB Property Group, LLC" are the same)
2. Standardizing jurisdiction names (e.g., "Charlotte, NC" and "City of Charlotte, NC" are the same)
3. Normalizing zoning codes to their base code (e.g., "N1-B (Neighborhood 1-B)" should be "N1-B")

Return the normalized data in the same JSON structure, using exact matches from existing data where applicable.`;

    try {
        const completion = await openai.chat.completions.create({
            model: process.env.OPENAI_MODEL || "x-ai/grok-4.1-fast",
            messages: [
                {
                    role: "system",
                    content: "You are a data normalization expert. Standardize entity names to match existing records."
                },
                {
                    role: "user",
                    content: normalizationPrompt
                }
            ],
            response_format: { type: "json_object" }
        });

        const normalized = JSON.parse(completion.choices[0].message.content || '{}');
        return { ...extractedInfo, ...normalized };
    } catch (error) {
        console.error('Normalization error:', error);
        return extractedInfo;
    }
}

async function processDocument(documentId: string, text: string) {
    try {
        let extractedInfo = await extractPetitionInfoWithAI(text);

        if (!extractedInfo) {
            await prisma.document.update({
                where: { id: documentId },
                data: {
                    status: 'failed',
                    processedAt: new Date()
                }
            });
            return;
        }
        
        extractedInfo = await normalizeExtractedData(extractedInfo);
        console.log('Normalized Extracted Info:', extractedInfo);
        let developerId = null;
        if (extractedInfo.developerName) {
            const developer = await prisma.developer.upsert({
                where: { name: extractedInfo.developerName as string },
                update: {
                    lastActivityAt: new Date(),
                    totalPetitions: { increment: 1 }
                },
                create: {
                    name: extractedInfo.developerName as string,
                    contactInfo: extractedInfo.developerContact as string || null,
                    totalPetitions: 1
                }
            });
            developerId = developer.id;
        }

        const existingPetition = await findExistingPetition(extractedInfo, developerId);
        
        if (existingPetition) {
            // Enrich existing petition with new data
            await enrichPetition(existingPetition.id, extractedInfo);
            await prisma.document.update({
                where: { id: documentId },
                data: {
                    status: 'completed',
                    processedAt: new Date()
                }
            });
            await updateSystemIntelligence();
            return;
        }
        
        const petition = await prisma.petition.create({
            data: {
                petitionNumber: extractedInfo.petitionNumber as string || null,
                title: extractedInfo.title as string,
                description: extractedInfo.description as string || null,
                submissionDate: extractedInfo.submissionDate
                    ? new Date(extractedInfo.submissionDate as string)
                    : new Date(),
                status: extractedInfo.status as string || 'pending',
                petitionType: extractedInfo.petitionType as string,
                typeConfidence: extractedInfo.typeConfidence as number,
                classificationReason: extractedInfo.classificationReason as string || null,
                address: extractedInfo.address as string || null,
                parcelId: extractedInfo.parcelId as string || null,
                jurisdiction: extractedInfo.jurisdiction as string || null,
                currentZoning: extractedInfo.currentZoning as string || null,
                proposedZoning: extractedInfo.proposedZoning as string || null,
                lotSize: extractedInfo.lotSize as number || null,
                proposedUnits: extractedInfo.proposedUnits as number || null,
                developerId,
                documentId
            }
        });

        await generatePetitionInsights(petition.id, extractedInfo);
        await prisma.document.update({
            where: { id: documentId },
            data: {
                status: 'completed',
                processedAt: new Date()
            }
        });

        await updateSystemIntelligence();

    } catch (error) {
        console.error('Document processing error:', error);
        await prisma.document.update({
            where: { id: documentId },
            data: {
                status: 'failed',
                processedAt: new Date()
            }
        });
    }
}

async function findExistingPetition(extractedInfo: Record<string, unknown>, developerId: string | null) {
    if (extractedInfo.petitionNumber) {
        const existing = await prisma.petition.findFirst({
            where: { petitionNumber: extractedInfo.petitionNumber as string }
        });
        if (existing) return existing;
    }

    if (extractedInfo.parcelId) {
        const existing = await prisma.petition.findFirst({
            where: { parcelId: extractedInfo.parcelId as string }
        });
        if (existing) return existing;
    }

    if (extractedInfo.address && developerId) {
        const existing = await prisma.petition.findFirst({
            where: {
                address: extractedInfo.address as string,
                developerId: developerId
            }
        });
        if (existing) return existing;
    }
    
    return null;
}

async function enrichPetition(petitionId: string, newInfo: Record<string, unknown>) {
    const current = await prisma.petition.findUnique({
        where: { id: petitionId }
    });
    
    if (!current) return;
    
    const updateData: Record<string, unknown> = {};

    if (!current.description && newInfo.description) updateData.description = newInfo.description;
    if (!current.address && newInfo.address) updateData.address = newInfo.address;
    if (!current.parcelId && newInfo.parcelId) updateData.parcelId = newInfo.parcelId;
    if (!current.jurisdiction && newInfo.jurisdiction) updateData.jurisdiction = newInfo.jurisdiction;
    if (!current.currentZoning && newInfo.currentZoning) updateData.currentZoning = newInfo.currentZoning;
    if (!current.proposedZoning && newInfo.proposedZoning) updateData.proposedZoning = newInfo.proposedZoning;
    if (!current.lotSize && newInfo.lotSize) updateData.lotSize = newInfo.lotSize;
    if (!current.proposedUnits && newInfo.proposedUnits) updateData.proposedUnits = newInfo.proposedUnits;
    
    if (newInfo.status && newInfo.status !== current.status) {
        updateData.status = newInfo.status;
    }
    
    if ((newInfo.typeConfidence as number) > current.typeConfidence) {
        updateData.typeConfidence = newInfo.typeConfidence;
        updateData.petitionType = newInfo.petitionType;
        updateData.classificationReason = newInfo.classificationReason;
    }
    
    if (Object.keys(updateData).length > 0) {
        updateData.updatedAt = new Date();
        await prisma.petition.update({
            where: { id: petitionId },
            data: updateData
        });
        
        console.log(`Enriched petition ${petitionId} with ${Object.keys(updateData).length} new fields`);
    }
}

async function generatePetitionInsights(petitionId: string, extractedInfo: Record<string, unknown>) {
    const insights = [];
    if ((extractedInfo.typeConfidence as number) < 0.6) {
        insights.push({
            insightType: 'red_flag',
            title: 'Low Classification Confidence',
            description: 'The petition type classification has low confidence. Manual review recommended.',
            confidence: 0.8
        });
    }

    if (extractedInfo.petitionType === 'developer-led' && extractedInfo.proposedUnits && (extractedInfo.proposedUnits as number) > 50) {
        insights.push({
            insightType: 'opportunity',
            title: 'Large Development Project',
            description: `This is a significant development with ${extractedInfo.proposedUnits} proposed units.`,
            confidence: 0.9
        });
    }

    for (const insight of insights) {
        await prisma.petitionInsight.create({
            data: {
                petitionId,
                ...insight
            }
        });
    }
}

async function updateSystemIntelligence() {
    // Simplified - no complex intelligence calculations needed
    return;
}
