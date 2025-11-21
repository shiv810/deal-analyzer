import { FileUpload } from '@/components/file-upload';
import { SimpleDashboard } from '@/components/simple-dashboard';

export default function Home() {
  return (
    <main className="min-h-screen from-gray-50 to-gray-100">
      <div className="container mx-auto py-8 px-4 max-w-7xl">
        <div className="mb-8 text-center">
          <h1 className="text-5xl font-bold bg-black bg-clip-text text-transparent mb-3">
            Deal Analyzer
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Track which developers are rezoning which zoning codes
          </p>
        </div>

        <div className="mb-8">
          <FileUpload />
        </div>

        <SimpleDashboard />
      </div>
    </main>
  );
}
