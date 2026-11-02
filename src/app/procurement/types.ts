export type Criticality = 'VITAL' | 'ESSENTIAL' | 'DESIRABLE';

export type PoStage = 
  | 'DRAFT' 
  | 'APPROVED' 
  | 'ISSUED' 
  | 'PARTIALLY_RECEIVED' 
  | 'COMPLETE' 
  | 'CLOSED';

export interface BulkTier {
  minQty: number;
  maxQty: number | null; // null for "+"
  discountPct: number;
  unitPrice: number;
}

export interface VendorQuote {
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  contactPerson: string;
  email: string;
  phone: string;
  isContracted: boolean;
  baseUnitPrice: number;
  currency: string;
  bulkTiers: BulkTier[];
  quotedLeadTimeDays: number;
  historicalLeadTimeDays: number;
  leadTimeVarianceDays: number; // positive means delayed
  otifScorePct: number; // On-Time In-Full
  defectRatePct: number;
  defectPpm: number;
  moq: number;
  warrantyMonths: number;
  warrantyTerms: string;
  paymentTerms: string;
  complianceRating: 'A+' | 'A' | 'B' | 'C';
  tags: Array<'Best Value' | 'Fastest Lead Time' | 'Preferred Contracted Vendor'>;
}

export interface PartSku {
  sku: string;
  name: string;
  category: string;
  criticality: Criticality;
  machineModel: string;
  unit: string;
  currentStock: number;
  reorderPoint: number;
  safetyStock: number;
  monthlyConsumption: number;
  defaultSimulateQty: number;
  quotes: VendorQuote[];
}

export interface BackorderLine {
  id: string;
  poNumber: string;
  poDate: string;
  vendorId: string;
  vendorName: string;
  vendorCode: string;
  sku: string;
  partDescription: string;
  unit: string;
  criticality: Criticality;
  orderedQty: number;
  receivedQty: number;
  remainingQty: number;
  unitPrice: number;
  currency: string;
  daysOpen: number;
  expectedArrivalDate: string;
  warehouseLocation: string;
  fulfillmentPct: number;
  isOverdue: boolean;
  expedited: boolean;
  expediteNote?: string;
  splitShipments?: Array<{
    consignmentNo: string;
    carrier: string;
    qty: number;
    eta: string;
  }>;
}

export interface PoHealthRecord {
  id: string;
  poNumber: string;
  vendorName: string;
  vendorCode: string;
  issueDate: string;
  expectedDate: string;
  actualOrPromisedDate: string;
  totalValue: number;
  currency: string;
  lineItemsCount: number;
  criticality: Criticality;
  warehouseLocation: string;
  status: PoStage;
  leadTimeVarianceDays: number;
  riskScore: 'HEALTHY' | 'MODERATE_RISK' | 'CRITICAL_DELAY';
  notes: string;
}
