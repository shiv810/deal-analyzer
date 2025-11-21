import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const petitions = await prisma.petition.findMany({
      include: {
        developer: true,
        insights: true,
        document: {
          select: {
            originalName: true,
            uploadedAt: true,
            status: true
          }
        }
      },
      orderBy: {
        submissionDate: 'desc'
      },
      take: 50
    });

    return NextResponse.json({ petitions });
  } catch (error) {
    console.error('Error fetching petitions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch petitions' },
      { status: 500 }
    );
  }
}
