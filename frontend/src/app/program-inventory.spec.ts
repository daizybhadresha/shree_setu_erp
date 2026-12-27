import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService, InventoryDashboard, ParcelDetail } from './api.service';
import { App } from './app';

describe('Program & Inventory', () => {
  const dashboard: InventoryDashboard = {
    metrics: {
      total_quantity_received: 18,
      total_quantity_programmed: 14,
      total_invoice_generated: 2,
      total_dc_generated: 1,
    },
    program_summary: [
      { program_type: 'Hakoba', quantity: 8, percentage: 57.14 },
      { program_type: 'Embroidery', quantity: 6, percentage: 42.86 },
    ],
    parcels: [
      {
        inward_receipt_id: 'parcel-1',
        challan_number: 'CH-101',
        party: 'Party One',
        quantity: 10,
        program_status: 'Partial',
        invoice_status: 'Done',
        dc_status: 'Pending',
        search_text: 'CH-101 Party One LR-101 Hakoba',
        program_types: ['Hakoba'],
        invoice_numbers: ['INV-1'],
        dc_numbers: [],
        bale_numbers: ['B-1'],
      },
      {
        inward_receipt_id: 'parcel-2',
        challan_number: 'CH-202',
        party: 'Party Two',
        quantity: 8,
        program_status: 'Set',
        invoice_status: 'Partial',
        dc_status: 'Done',
        search_text: 'CH-202 Party Two LR-202 Embroidery',
        program_types: ['Embroidery'],
        invoice_numbers: ['INV-2'],
        dc_numbers: ['DC-2'],
        bale_numbers: ['B-2'],
      },
    ],
  };
  const detail: ParcelDetail = {
    inward_receipt_id: 'parcel-1',
    party_name: 'Party One',
    factory_name: 'Main Factory',
    lr_number: 'LR-101',
    party_challan_number: 'CH-101',
    party_challan_date: '2026-12-20',
    bale_numbers: ['B-1'],
    bale_count: 1,
    saree_description: 'Silk saree',
    received_quantity: 10,
    allocations: [
      { program_type: 'Hakoba', allocated_quantity: 6, percentage: 60 },
    ],
    total_programmed: 6,
    unallocated_quantity: 4,
    program_status: 'Partial',
    invoice_status: 'Done',
    dc_status: 'Pending',
    invoices: [{
      document_id: 'invoice-1',
      invoice_number: 'INV-1',
      invoice_date: '2026-12-21',
      program_type: 'Hakoba',
      quantity: 10,
      amount: 500,
      status: 'Done',
    }],
    delivery_challans: [],
    history: [{
      event_type: 'INWARD',
      title: 'Inward parcel received',
      description: 'CH-101 from Party One',
      quantity: 10,
      timestamp: '2026-12-20T10:00:00Z',
    }],
  };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{
        provide: ApiService,
        useValue: {
          get: (path: string) => of(path === '/inventory' ? dashboard : detail),
        },
      }],
    }).compileComponents();
  });

  it('renders exactly four metrics and the six requested register columns', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.selectPage('inventory');
    fixture.detectChanges();

    expect(Array.from(
      fixture.nativeElement.querySelectorAll('.inventory-kpi-card small'),
      (element: HTMLElement) => element.textContent?.trim(),
    )).toEqual([
      'Total Quantity Received',
      'Total Quantity Programmed',
      'Total Invoice Generated',
      'Total DC Generated',
    ]);
    const headings = Array.from(
      fixture.nativeElement.querySelectorAll('.inventory-register-table thead .inventory-sort'),
      (element: HTMLElement) => element.textContent?.replace(/[↕↑↓]/g, '').trim(),
    );
    expect(headings).toEqual(['Challan Number', 'Party', 'Quantity', 'Program', 'Invoice', 'DC']);
    expect(fixture.nativeElement.querySelector('.inventory-register-table')?.textContent).not.toContain('LR Number');
  });

  it('searches globally and supports independent column filtering and sorting', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.selectPage('inventory');
    app.updateInventorySearch('LR-202');
    expect(app.inventoryFilteredRows().map(row => row.inward_receipt_id)).toEqual(['parcel-2']);

    app.updateInventorySearch('');
    app.toggleInventoryFilter('program', 'Set');
    expect(app.inventoryFilteredRows().map(row => row.inward_receipt_id)).toEqual(['parcel-2']);

    app.clearInventoryFilters();
    app.sortInventory('quantity');
    expect(app.inventoryFilteredRows().map(row => row.quantity)).toEqual([8, 10]);
  });

  it('opens a dedicated read-only detail view without LR Date', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.selectPage('inventory');
    app.openParcelDetail('parcel-1');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.inventory-detail-page')).not.toBeNull();
    expect(root.textContent).toContain('Inward Receipt Details');
    expect(root.textContent).toContain('Program Allocation');
    expect(root.textContent).toContain('Invoice Details');
    expect(root.textContent).toContain('Delivery Challan / Outward Details');
    expect(root.textContent).toContain('Parcel History');
    expect(root.textContent).toContain('LR Number');
    expect(root.textContent).not.toContain('LR Date');
    expect(root.querySelector('.inventory-readonly')?.textContent).toContain('Read only');
  });
});
