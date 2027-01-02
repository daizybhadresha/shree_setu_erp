import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject, isDevMode } from '@angular/core';
import { Observable } from 'rxjs';

export interface LoginResponse {
  access_token: string;
  token_type: 'bearer';
  user: User;
}

export interface User {
  id: string;
  email: string;
  display_name: string;
  role: 'admin' | 'inventory' | 'staff';
  is_active: boolean;
}

export interface StoredDocument {
  id: string;
  document_type: 'INVOICE' | 'DELIVERY_CHALLAN';
  document_number: string;
  document_date: string;
  party_name: string;
  source_deleted: boolean;
  created_at: string;
  size_bytes: number;
  file_name: string;
}

export interface Party {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  address_line?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  gst_number: string | null;
  is_active: boolean;
}
export interface BrokerLedgerEntry {
  id: string;
  outward_document_id: string | null;
  entry_type: 'ACCRUAL' | 'REVERSAL' | 'PAYMENT' | 'ADJUSTMENT' | 'PARTY_PAID';
  entry_date: string;
  signed_amount: number;
  brokerage_amount: number;
  party_name: string | null;
  reference: string | null;
  notes: string | null;
}

export interface BrokerLedger {
  balance: number;
  entries: BrokerLedgerEntry[];
}

export interface Broker {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  address_line?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  default_brokerage_rate: number;
  is_active: boolean;
}
export interface Factory { id: string; name: string; address: string | null; address_line: string | null; city: string | null; state: string | null; pincode: string | null; is_active: boolean; }
export interface Item {
  id: string;
  parent_item_id: string | null;
  name: string;
  default_rate?: number | null;
  is_active: boolean;
}
export interface LegalEntity {
  id: string;
  legal_name: string;
  address: string | null;
  address_line?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  mobile_number: string | null;
  email: string | null;
  bank_account_holder: string | null;
  bank_name: string | null;
  bank_branch: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  pan: string;
  gstin: string | null;
  entity_type: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface PartyItemRate {
  id?: string;
  party_id: string;
  item_id: string;
  agreed_rate: number;
  effective_from: string;
  is_active: boolean;
}

export interface ReceiptLine {
  id: string;
  item_id: string | null;
  bale_number: string;
  quantity_received: number;
  item_details: ReceiptItemDetail[];
}
export interface ReceiptItemDetail {
  id: string;
  item_id: string;
  item_name: string;
  quantity: number;
}

export interface Receipt {
  id: string;
  receipt_number: string;
  factory_id: string;
  party_id: string | null;
  receipt_date: string;
  lr_number: string;
  lr_date?: string | null;
  saree_description?: string | null;
  challan_number: string | null;
  challan_date: string | null;
  total_item_quantity?: number | null;
  notes: string | null;
  lines: ReceiptLine[];
}

export interface AvailableStock {
  receipt_line_id: string;
  item_id: string | null;
  item_name: string;
  bale_number: string;
  receipt_number: string;
  receipt_date: string;
  party_id: string;
  party_name: string;
  lr_number: string;
  challan_number: string | null;
  challan_date: string | null;
  received_quantity: number;
  available_quantity: number;
  invoice_available_quantity: number;
  paired_available_quantity: number;
  item_details: AvailableStockItem[];
}

export interface AvailableStockItem {
  item_id: string;
  item_name: string;
  quantity: number;
  invoice_available_quantity: number;
  delivery_available_quantity: number;
  paired_available_quantity: number;
}

export interface PairedOutwardResponse {
  invoice: OutwardDocument;
  delivery_challan: OutwardDocument;
}

export interface OutwardDocumentLine {
  id: string;
  item_id: string | null;
  receipt_line_id: string | null;
  item_name: string;
  bale_number: string | null;
  source_challan_number: string | null;
  source_challan_date: string | null;
  is_reject_return: boolean;
  quantity: number;
  unit_rate: number;
  tax_rate: number;
  line_subtotal: number;
  tax_amount: number;
  line_total: number;
}

export interface OutwardDocument {
  id: string;
  document_type: 'SUPPLIER_INVOICE' | 'DELIVERY_CHALLAN';
  document_number: string;
  document_date: string;
  due_date: string | null;
  entity_id: string;
  entity_name: string;
  entity_address: string | null;
  entity_mobile_number: string | null;
  entity_email: string | null;
  entity_bank_account_holder: string | null;
  entity_bank_name: string | null;
  entity_bank_branch: string | null;
  entity_bank_account_number: string | null;
  entity_bank_ifsc: string | null;
  entity_pan: string;
  entity_gstin: string | null;
  entity_type: string;
  delivery_challan_number: string | null;
  party_id: string;
  party_name: string;
  party_address: string | null;
  party_phone: string | null;
  party_gst_number: string | null;
  subtotal: number;
  tax_total: number;
  grand_total: number;
  broker_id: string | null;
  brokerage_payer: 'PARTY' | 'COMPANY' | null;
  brokerage_rate: number | null;
  brokerage_amount: number;
  tax_type: 'NONE' | 'CGST_SGST' | 'IGST';
  taxable_amount: number | null;
  notes: string | null;
  lines: OutwardDocumentLine[];
}

export type InventoryProgressStatus = 'Done' | 'Partial' | 'Pending';

export interface InventoryMetrics {
  total_quantity_received: number;
  total_quantity_programmed: number;
  total_invoice_generated: number;
  total_dc_generated: number;
}

export interface ProgramSummary {
  program_type: string;
  quantity: number;
  percentage: number;
}

export interface ParcelRegister {
  inward_receipt_id: string;
  challan_number: string | null;
  party: string;
  quantity: number;
  program_status: 'Set' | 'Partial';
  invoice_status: InventoryProgressStatus;
  dc_status: InventoryProgressStatus;
  search_text: string;
  program_types: string[];
  invoice_numbers: string[];
  dc_numbers: string[];
  bale_numbers: string[];
}

export interface InventoryDashboard {
  metrics: InventoryMetrics;
  program_summary: ProgramSummary[];
  parcels: ParcelRegister[];
}

export interface ParcelProgramAllocation {
  program_type: string;
  allocated_quantity: number;
  percentage: number;
}

export interface ParcelInvoice {
  document_id: string;
  invoice_number: string;
  invoice_date: string;
  program_type: string;
  quantity: number;
  amount: number;
  status: InventoryProgressStatus;
}

export interface ParcelDeliveryChallan {
  document_id: string;
  dc_number: string;
  dc_date: string;
  program_type: string;
  dispatched_quantity: number;
  accepted_quantity: number | null;
  rejected_quantity: number | null;
  status: InventoryProgressStatus;
}

export interface ParcelHistoryEvent {
  event_type: 'INWARD' | 'ALLOCATION' | 'INVOICE' | 'DISPATCH';
  title: string;
  description: string;
  quantity: number | null;
  timestamp: string;
}

export interface ParcelDetail {
  inward_receipt_id: string;
  party_name: string;
  factory_name: string;
  lr_number: string;
  party_challan_number: string | null;
  party_challan_date: string | null;
  bale_numbers: string[];
  bale_count: number;
  saree_description: string | null;
  received_quantity: number;
  allocations: ParcelProgramAllocation[];
  total_programmed: number;
  unallocated_quantity: number;
  program_status: 'Set' | 'Partial';
  invoice_status: InventoryProgressStatus;
  dc_status: InventoryProgressStatus;
  invoices: ParcelInvoice[];
  delivery_challans: ParcelDeliveryChallan[];
  history: ParcelHistoryEvent[];
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  readonly baseUrl = this.resolveBaseUrl();

  private resolveBaseUrl(): string {
    const configured = (globalThis as { __SHREE_SETU_API__?: string }).__SHREE_SETU_API__?.trim();
    if (configured) {
      const baseUrl = configured.replace(/\/+$/, '');
      if (!isDevMode() && !baseUrl.startsWith('https://')) {
        throw new Error('The production API URL must use HTTPS.');
      }
      return baseUrl;
    }
    return '/api';
  }

  private headers(): HttpHeaders {
    const token = localStorage.getItem('shree_setu_token');
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  getBrokerLedger(brokerId: string): Observable<BrokerLedger> {
    return this.get<BrokerLedger>(`/brokers/${brokerId}/ledger`);
  }

  recordBrokerPayment(brokerId: string, payload: { entry_date: string; amount: number; reference: string | null; notes: string | null }): Observable<BrokerLedgerEntry> {
    return this.post<BrokerLedgerEntry>(`/brokers/${brokerId}/payments`, payload);
  }

  login(organisationSlug: string, email: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.baseUrl}/auth/login`, {
      organisation_slug: organisationSlug,
      email,
      password,
    });
  }

  get<T>(path: string): Observable<T> {
    return this.http.get<T>(`${this.baseUrl}${path}`, { headers: this.headers() });
  }

  getBlob(path: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}${path}`, {
      headers: this.headers(),
      responseType: 'blob',
    });
  }

  postPdf(path: string, pdf: Blob): Observable<void> {
    const headers = this.headers().set('Content-Type', 'application/pdf');
    return this.http.post<void>(`${this.baseUrl}${path}`, pdf, { headers });
  }

  post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(`${this.baseUrl}${path}`, body, { headers: this.headers() });
  }

  patch<T>(path: string, body: unknown): Observable<T> {
    return this.http.patch<T>(`${this.baseUrl}${path}`, body, { headers: this.headers() });
  }

  put<T>(path: string, body: unknown): Observable<T> {
    return this.http.put<T>(`${this.baseUrl}${path}`, body, { headers: this.headers() });
  }

  delete<T>(path: string): Observable<T> {
    return this.http.delete<T>(`${this.baseUrl}${path}`, { headers: this.headers() });
  }
}
