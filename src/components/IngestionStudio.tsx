import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  MessageSquare,
  PlusCircle,
  Upload,
} from 'lucide-react';
import { SAMPLE_MESSY_INPUTS } from '../data/seedData';
import type {
  DataSourceType,
  IndustrialNode,
  ParsedIngestionItem,
  SparePartListing,
} from '../types/spare';
import { parseMessyInventory } from '../utils/messyParser';

interface IngestionStudioProps {
  nodes: IndustrialNode[];
  onPublishListings: (newListings: SparePartListing[]) => void;
}

export const IngestionStudio: React.FC<IngestionStudioProps> = ({
  nodes,
  onPublishListings,
}) => {
  const [rawText, setRawText] = useState<string>(SAMPLE_MESSY_INPUTS.whatsappRegister);
  const [sourceType, setSourceType] = useState<DataSourceType>('whatsapp_note');
  const [selectedNodeId, setSelectedNodeId] = useState<string>(nodes[0]?.id || '');
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [publishedBanner, setPublishedBanner] = useState<number | null>(null);

  const parsedItems = useMemo(() => parseMessyInventory(rawText), [rawText]);

  const activeItems = useMemo(
    () => parsedItems.filter((item) => !excludedIds.has(item.id)),
    [parsedItems, excludedIds]
  );

  const handleLoadSample = (sampleText: string, src: DataSourceType) => {
    setRawText(sampleText);
    setSourceType(src);
    setExcludedIds(new Set());
    setPublishedBanner(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      setRawText(text);
      setSourceType('spreadsheet_import');
      setExcludedIds(new Set());
      setPublishedBanner(null);
    };
    reader.readAsText(file);
  };

  const toggleItem = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePublish = () => {
    if (!activeItems.length || !selectedNodeId) return;
    const now = Date.now();
    const newListings: SparePartListing[] = activeItems.map((item, i) => ({
      id: `ingested-${now}-${i}`,
      nodeId: selectedNodeId,
      rawLabel: item.rawLine,
      partName: item.partName,
      normalizedSku: item.normalizedSku || `CUST-${now % 1000}-${i}`,
      rawSku: item.rawSku || undefined,
      category: item.category,
      quantity: item.quantity,
      isQtyApproximate: item.isQtyApproximate,
      unit: 'pcs',
      condition: item.condition,
      binLocation: item.binLocation,
      dataSource: sourceType,
      lastUpdatedLabel: 'Just added',
      hoursSinceConfirmed: 0.1,
    }));

    onPublishListings(newListings);
    setPublishedBanner(newListings.length);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Share Idle Spare Parts From Your Store
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              No special software needed. Upload a basic Excel/CSV file, or paste rough notes
              from WhatsApp or a paper notebook — we clean it up automatically.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer shrink-0">
            <Upload className="h-4 w-4 text-indigo-600" />
            Upload Excel / CSV File
            <input
              type="file"
              accept=".csv,.tsv,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        {/* Step 1: Store & Format */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              1. Which factory or shop is this from?
            </label>
            <select
              value={selectedNodeId}
              onChange={(e) => setSelectedNodeId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.zone})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              2. Where did this list come from?
            </label>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as DataSourceType)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500"
            >
              <option value="whatsapp_note">WhatsApp / Text Message</option>
              <option value="spreadsheet_import">Basic Excel / CSV Sheet</option>
              <option value="paper_ocr">Paper Register / Notebook</option>
              <option value="live_verified">Counted on Shelf Today</option>
            </select>
          </div>
        </div>

        {/* Sample Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Try an example list:</span>
          <button
            type="button"
            onClick={() =>
              handleLoadSample(SAMPLE_MESSY_INPUTS.whatsappRegister, 'whatsapp_note')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100 cursor-pointer"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Sample WhatsApp Note
          </button>
          <button
            type="button"
            onClick={() =>
              handleLoadSample(SAMPLE_MESSY_INPUTS.excelCsv, 'spreadsheet_import')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Sample Excel Sheet
          </button>
          <button
            type="button"
            onClick={() => handleLoadSample(SAMPLE_MESSY_INPUTS.paperOcr, 'paper_ocr')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            Sample Paper Notebook
          </button>
        </div>

        <textarea
          rows={5}
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            setPublishedBanner(null);
          }}
          placeholder="Paste your spare parts list here (one item per line)..."
          className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Found <strong>{activeItems.length}</strong> parts ready to add below.
          </span>
          <button
            type="button"
            onClick={handlePublish}
            disabled={!activeItems.length}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" />
            Add {activeItems.length} Part{activeItems.length === 1 ? '' : 's'} to Directory
          </button>
        </div>

        {publishedBanner !== null && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            Added <strong>{publishedBanner}</strong> parts! Go to{' '}
            <strong>Find a Part</strong> to search them right away.
          </div>
        )}
      </div>

      {/* Simple Preview Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            3. Check What We Understood ({parsedItems.length} items)
          </h3>
          <span className="text-xs text-slate-500">
            Uncheck any line you don&apos;t want to share
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5">Share?</th>
                <th className="px-4 py-2.5">Part Name</th>
                <th className="px-4 py-2.5">Part Code</th>
                <th className="px-4 py-2.5">Type & Shelf</th>
                <th className="px-4 py-2.5">Qty</th>
                <th className="px-4 py-2.5">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {parsedItems.map((item: ParsedIngestionItem) => {
                const included = !excludedIds.has(item.id);
                return (
                  <tr
                    key={item.id}
                    className={included ? 'bg-white' : 'bg-slate-50 opacity-50'}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={included}
                        onChange={() => toggleItem(item.id)}
                        className="h-4 w-4 rounded border-slate-300 cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="font-semibold text-slate-900">{item.partName}</div>
                      <div className="text-xs text-slate-400 truncate">
                        Original: {item.rawLine}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {item.normalizedSku ? (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                          {item.normalizedSku}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">By name only</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{item.category}</div>
                      <div className="text-xs text-slate-500">{item.binLocation}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {item.isQtyApproximate ? 'About ' : ''}
                      {item.quantity} pcs
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.isQtyApproximate || item.condition === 'Unverified' ? (
                        <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-amber-800 font-medium">
                          Buyer will confirm
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-emerald-800 font-medium">
                          Ready to share
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
