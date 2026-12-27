import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { App } from './app';
import { ApiService, Factory, Item, ItemCategory, LegalEntity, OutwardDocument, PairedOutwardResponse, Party, PartyItemRate, Receipt } from './api.service';

describe('Inward-only App', () => {
  let postCalls: Array<{ path: string; body: unknown }>;
  let patchCalls: Array<{ path: string; body: unknown }>;
  let putCalls: Array<{ path: string; body: unknown }>;
  let deleteCalls: string[];
  let getResponses: Record<string, unknown>;

  beforeEach(async () => {
    localStorage.clear();
    postCalls = [];
    patchCalls = [];
    putCalls = [];
    deleteCalls = [];
    getResponses = {};
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{
        provide: ApiService,
        useValue: {
          login: () => of({}),
          get: (path: string) => of(getResponses[path] ?? []),
          getBrokerLedger: (brokerId: string) => of(getResponses[`/brokers/${brokerId}/ledger`]),
          post: (path: string, body: unknown) => {
            postCalls.push({ path, body });
            if (path.startsWith('/outward/') && path.endsWith('/restore')) {
              return of(getResponses[path] ?? []);
            }
            if (path === '/parties') {
              return of({
                id: 'party-new',
                name: 'New Customer',
                phone: '+911234567890',
                address: 'Main Road',
                gst_number: '22AAAAA0000A1Z5',
                is_active: true,
              } satisfies Party);
            }
            if (path === '/factories') {
              return of({
                id: 'factory-new',
                name: 'New Factory',
                address: 'Main Road',
                is_active: true,
              } satisfies Factory);
            }
            if (path === '/legal-entities') {
              return of({
                id: 'entity-new',
                legal_name: 'Kankai Textiles Private Limited',
                address: null,
                mobile_number: null,
                email: null,
                bank_account_holder: null,
                bank_name: null,
                bank_branch: null,
                bank_account_number: null,
                bank_ifsc: null,
                pan: 'ABCDE1234F',
                gstin: '22ABCDE1234F1Z5',
                entity_type: 'PRIVATE_LIMITED_COMPANY',
                status: 'ACTIVE',
              } satisfies LegalEntity);
            }
            if (path === '/items') {
              const payload = body as { name: string; category_id: string; description: string | null; base_uom: string };
              return of({
                id: 'item-new',
                parent_item_id: null,
                category: 'Sarees',
                ...payload,
                is_active: true,
              } satisfies Item);
            }
            if (path === '/item-categories') {
              return of({ id: 'category-new', name: 'Thread', is_active: true } satisfies ItemCategory);
            }
            if (path === '/outward/paired') {
              const payload = body as {
                entity_id: string;
                party_id: string;
                document_date: string;
                notes: string | null;
                lines: Array<{
                  item_id: string | null;
                  receipt_line_id: string;
                  quantity: number;
                  unit_rate: number;
                  tax_rate: number;
                  is_reject_return: boolean;
                }>;
              };
              const invoiceLines = payload.lines.map((line, index) => ({
                id: `invoice-line-${index + 1}`,
                ...line,
                item_name: line.is_reject_return ? 'Reject Return' : 'Saree',
                bale_number: '100',
                source_challan_number: 'CH-001',
                source_challan_date: null,
                is_reject_return: line.is_reject_return,
                line_subtotal: line.quantity * line.unit_rate,
                tax_amount: line.quantity * line.unit_rate * line.tax_rate / 100,
                line_total: line.quantity * line.unit_rate * (1 + line.tax_rate / 100),
              }));
              const invoice = {
                id: 'invoice-1',
                document_type: 'SUPPLIER_INVOICE',
                document_number: 'INV-2026-KT-0001',
                document_date: payload.document_date,
                due_date: null,
                entity_id: payload.entity_id,
                entity_name: 'Kankai Textiles Private Limited',
                entity_address: null,
                entity_mobile_number: null,
                entity_bank_account_holder: 'Kankai Textiles Private Limited',
                entity_bank_name: 'State Bank of India',
                entity_bank_branch: 'Surat Main',
                entity_bank_account_number: '123456789012',
                entity_bank_ifsc: 'SBIN0001234',
                entity_pan: 'ABCDE1234F',
                entity_gstin: null,
                entity_type: 'PRIVATE_LIMITED_COMPANY',
                delivery_challan_number: 'DC-2026-KT-0001',
                party_id: payload.party_id,
                party_name: 'Supplier',
                party_address: null,
                party_phone: null,
                party_gst_number: null,
                subtotal: 200,
                tax_total: 10,
                grand_total: 210,
                notes: payload.notes,
                entity_email: null,
                broker_id: null,
                brokerage_payer: null,
                brokerage_rate: null,
                brokerage_amount: 0,
                tax_type: 'CGST_SGST',
                taxable_amount: 200,
                lines: invoiceLines,
              } satisfies OutwardDocument;
              const deliveryChallan = {
                ...invoice,
                id: 'challan-1',
                document_type: 'DELIVERY_CHALLAN',
                document_number: 'DC-2026-KT-0001',
                delivery_challan_number: null,
                subtotal: 0,
                tax_total: 0,
                grand_total: 0,
                lines: payload.lines.map((line, index) => ({
                  id: `challan-line-${index + 1}`,
                  ...line,
                  item_name: line.is_reject_return ? 'Reject Return' : 'Saree',
                  bale_number: '100',
                  source_challan_number: 'CH-001',
                  source_challan_date: null,
                  is_reject_return: line.is_reject_return,
                  unit_rate: 0,
                  tax_rate: 0,
                  line_subtotal: 0,
                  tax_amount: 0,
                  line_total: 0,
                })),
              } satisfies OutwardDocument;
              return of({
                invoice,
                delivery_challan: deliveryChallan,
              } satisfies PairedOutwardResponse);
            }
            return of({
              id: 'receipt-1',
              receipt_number: 'RCV-001',
              factory_id: 'factory-1',
              party_id: 'party-1',
              receipt_date: '2026-12-18',
              lr_number: 'LR-001',
              challan_number: null,
              challan_date: null,
              notes: null,
              lines: [{
                id: 'line-1',
                item_id: 'item-1',
                bale_number: '100',
                quantity_received: 8,
                item_details: [],
              }],
            } satisfies Receipt);
          },
          patch: (path: string, body: unknown) => {
            patchCalls.push({ path, body });
            if (path.startsWith('/receipts/')) {
              return of({
                id: 'receipt-1',
                receipt_number: 'RCV-001',
                factory_id: 'factory-1',
                party_id: 'party-1',
                receipt_date: '2026-12-18',
                lr_number: 'LR-001',
                challan_number: 'CH-001',
                challan_date: '2026-12-19',
                notes: null,
                lines: [{
                  id: 'line-1',
                  item_id: 'item-1',
                  bale_number: '100',
                  quantity_received: 8,
                  item_details: [],
                }],
              } satisfies Receipt);
            }
            if (path.startsWith('/factories/')) {
              return of({
                id: 'factory-new',
                name: 'Updated Factory',
                address: 'New Road',
                is_active: true,
              } satisfies Factory);
            }
            if (path.startsWith('/legal-entities/')) {
              return of({
                id: 'entity-1',
                legal_name: 'Updated Textiles',
                address: null,
                mobile_number: null,
                email: null,
                bank_account_holder: null,
                bank_name: null,
                bank_branch: null,
                bank_account_number: null,
                bank_ifsc: null,
                pan: 'ABCDE1234F',
                gstin: '22ABCDE1234F1Z5',
                entity_type: 'PRIVATE_LIMITED_COMPANY',
                status: 'ACTIVE',
              } satisfies LegalEntity);
            }
            if (path.startsWith('/items/')) {
              const payload = body as { name: string; category_id: string; description: string | null; base_uom: string };
              return of({
                id: 'item-1',
                parent_item_id: null,
                category: 'Sarees',
                ...payload,
                is_active: true,
              } satisfies Item);
            }
            return of({
              id: 'party-1',
              name: 'Updated Customer',
              phone: '+919876543210',
              address: 'New Road',
              gst_number: '22BBBBB0000B1Z5',
              is_active: true,
            } satisfies Party);
          },
          delete: (path: string) => {
            deleteCalls.push(path);
            return of(getResponses[path]);
          },
          put: (path: string, body: unknown) => {
            putCalls.push({ path, body });
            if (path.startsWith('/receipts/')) {
              const payload = body as {
                party_id: string;
                factory_id: string;
                receipt_date: string;
                lr_number: string;
                challan_number: string | null;
                challan_date: string | null;
                total_item_quantity: number;
                notes: string | null;
                lines: Array<{
                  item_id: string | null;
                  bale_number: string;
                  quantity_received: number;
                  item_details: Array<{ item_id: string; quantity: number }>;
                }>;
              };
              return of({
                id: 'receipt-1',
                receipt_number: 'RCV-001',
                ...payload,
                lines: payload.lines.map((line, index) => ({
                  id: `line-${index + 1}`,
                  ...line,
                  item_details: line.item_details.map((detail, detailIndex) => ({
                    id: `detail-${detailIndex + 1}`,
                    item_name: 'Saree',
                    ...detail,
                  })),
                })),
              } satisfies Receipt);
            }
            return of({
              id: 'rate-1',
              party_id: 'party-1',
              item_id: 'item-1',
              agreed_rate: 160,
              effective_from: '2026-11-01',
              is_active: true,
            } satisfies PartyItemRate);
          },
        },
      }],
    }).compileComponents();
  });

  it('renders the sign-in screen when signed out', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sign in');
  });

  it('loads all broker ledgers and excludes party-paid entries from payable totals', () => {
    const app = TestBed.createComponent(App).componentInstance;
    app.brokers.set([
      { id: 'broker-1', name: 'Broker One', phone: null, address: null, default_brokerage_rate: 2, is_active: true },
      { id: 'broker-2', name: 'Broker Two', phone: null, address: null, default_brokerage_rate: 2, is_active: true },
    ]);
    getResponses['/brokers/broker-1/ledger'] = { balance: '100.00', entries: [
      { id: 'one', entry_type: 'ACCRUAL', entry_date: '2026-01-01', signed_amount: '100.00', brokerage_amount: '100.00' },
      { id: 'two', entry_type: 'PARTY_PAID', entry_date: '2026-01-02', signed_amount: '0.00', brokerage_amount: '20.00' },
    ] };
    getResponses['/brokers/broker-2/ledger'] = { balance: '50.00', entries: [
      { id: 'three', entry_type: 'ACCRUAL', entry_date: '2026-01-03', signed_amount: '50.00', brokerage_amount: '50.00' },
    ] };

    app.selectBrokerTab('ledger');
    expect(app.brokerLedgerEntries()).toHaveLength(3);
    expect(app.brokerPayableBalance()).toBe(150);
    expect(app.partyBrokeragePaid()).toBe(20);
    app.toggleLedgerBroker('broker-1', true);
    expect(app.brokerLedgerEntries()).toHaveLength(2);
    expect(app.brokerPayableBalance()).toBe(100);
    expect(app.ledgerStatus(app.brokerLedgerEntries()[0])).toBe('Paid by party');
  });

  it('starts on Home and calculates inward dashboard statistics', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    app.receipts.set([
      {
        id: 'receipt-today',
        receipt_number: 'RCV-TODAY',
        factory_id: 'factory-1',
        party_id: 'party-1',
        receipt_date: today,
        lr_number: 'LR-001',
        challan_number: null,
        challan_date: null,
        notes: null,
        lines: [{
          id: 'line-1',
          item_id: 'item-1',
          bale_number: '100',
          quantity_received: 8,
          item_details: [],
        }],
      },
      {
        id: 'receipt-older',
        receipt_number: 'RCV-OLDER',
        factory_id: 'factory-1',
        party_id: 'party-1',
        receipt_date: '2020-01-01',
        lr_number: 'LR-002',
        challan_number: 'CH-002',
        challan_date: null,
        notes: null,
        lines: [{
          id: 'line-2',
          item_id: 'item-1',
          bale_number: '101',
          quantity_received: 5,
          item_details: [],
        }],
      },
    ]);

    expect(app.activePage()).toBe('home');
    expect(app.totalReceipts()).toBe(2);
    expect(app.todayReceipts()).toBe(1);
    expect(app.totalPieces()).toBe(13);
    expect(app.pendingChallans()).toBe(1);
  });

  it('creates a legal entity with its normalised PAN and status', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.legalEntityForm = {
      legal_name: ' Kankai Textiles Private Limited ',
      address: ' 12 Textile Road ',
      mobile_number: ' +91 9876543210 ',
      email: '',
      bank_account_holder: ' Kankai Textiles Private Limited ',
      bank_name: ' State Bank of India ',
      bank_branch: ' Surat Main ',
      bank_account_number: ' 123456789012 ',
      bank_ifsc: ' sbin0001234 ',
      pan: 'abcde1234f',
      gstin: '22abcde1234f1z5',
      entity_type: 'PRIVATE_LIMITED_COMPANY',
      status: 'ACTIVE',
    };

    app.saveLegalEntity();

    expect(postCalls).toEqual([{
      path: '/legal-entities',
      body: {
        legal_name: 'Kankai Textiles Private Limited',
        address: '12 Textile Road',
        mobile_number: '+91 9876543210',
        email: null,
        bank_account_holder: 'Kankai Textiles Private Limited',
        bank_name: 'State Bank of India',
        bank_branch: 'Surat Main',
        bank_account_number: '123456789012',
        bank_ifsc: 'SBIN0001234',
        pan: 'ABCDE1234F',
        gstin: '22ABCDE1234F1Z5',
        entity_type: 'PRIVATE_LIMITED_COMPANY',
        status: 'ACTIVE',
      },
    }]);
    expect(app.legalEntities()[0].pan).toBe('ABCDE1234F');
    expect(app.legalEntities()[0].gstin).toBe('22ABCDE1234F1Z5');
    expect(app.success()).toContain('Legal entity added');
  });

  it('rejects a GSTIN that does not match the entity PAN', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.legalEntityForm = {
      legal_name: 'Kankai Textiles Private Limited',
      address: '',
      mobile_number: '',
      email: '',
      bank_account_holder: '',
      bank_name: '',
      bank_branch: '',
      bank_account_number: '',
      bank_ifsc: '',
      pan: 'ABCDE1234F',
      gstin: '22PQRSX5678L1Z5',
      entity_type: 'PRIVATE_LIMITED_COMPANY',
      status: 'ACTIVE',
    };

    app.saveLegalEntity();

    expect(postCalls).toEqual([]);
    expect(app.error()).toBe('Enter a valid GSTIN that matches the legal entity PAN.');
  });

  it('rejects an invalid bank IFSC code on a legal entity', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.legalEntityForm = {
      legal_name: 'Kankai Textiles Private Limited',
      address: '',
      mobile_number: '',
      email: '',
      bank_account_holder: '',
      bank_name: 'State Bank of India',
      bank_branch: '',
      bank_account_number: '123456789012',
      bank_ifsc: 'INVALID',
      pan: 'ABCDE1234F',
      gstin: '',
      entity_type: 'PRIVATE_LIMITED_COMPANY',
      status: 'ACTIVE',
    };

    app.saveLegalEntity();

    expect(postCalls).toEqual([]);
    expect(app.error()).toBe('Enter a valid 11-character IFSC code (e.g., SBIN0001234).');
  });

  it('updates a legal entity with a GSTIN', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.editingLegalEntityId.set('entity-1');
    app.legalEntityForm = {
      legal_name: ' Updated Textiles ',
      address: ' 14 New Road ',
      mobile_number: '+91 9999999999',
      email: '',
      bank_account_holder: '',
      bank_name: '',
      bank_branch: '',
      bank_account_number: '',
      bank_ifsc: '',
      pan: 'abcde1234f',
      gstin: '22abcde1234f1z5',
      entity_type: 'PRIVATE_LIMITED_COMPANY',
      status: 'ACTIVE',
    };

    app.saveLegalEntity();

    expect(patchCalls).toEqual([{
      path: '/legal-entities/entity-1',
      body: {
        legal_name: 'Updated Textiles',
        address: '14 New Road',
        mobile_number: '+91 9999999999',
        email: null,
        bank_account_holder: null,
        bank_name: null,
        bank_branch: null,
        bank_account_number: null,
        bank_ifsc: null,
        pan: 'ABCDE1234F',
        gstin: '22ABCDE1234F1Z5',
        entity_type: 'PRIVATE_LIMITED_COMPANY',
        status: 'ACTIVE',
      },
    }]);
    expect(app.success()).toContain('Legal entity updated');
  });

  it('saves an agreed party-item rate', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.items.set([{
      id: 'item-1',
      parent_item_id: null,
      category_id: 'category-1',
      name: 'Super Net Hakoba Scut',
      category: 'Sarees',
      description: 'Super net Hakoba saree',
      base_uom: 'PCS',
      is_active: true,
    }]);
    app.selectedRatePartyId.set('party-1');
    app.selectedRateCategory.set('Sarees');
    app.selectedRateItemId.set('item-1');
    app.partyItemRateForm = {
      agreed_rate: '160',
      effective_from: '2026-11-01',
      is_active: true,
    };

    app.savePartyItemRate();

    expect(putCalls).toEqual([{
      path: '/parties/party-1/item-rates/item-1',
      body: { agreed_rate: 160, effective_from: '2026-11-01', is_active: true },
    }]);
    expect(app.partyItemRates()[0].agreed_rate).toBe(160);
  });

  it('filters party-rate items by the selected category', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.items.set([
      {
        id: 'saree-1',
        parent_item_id: null,
        category_id: 'category-1',
        name: 'Plain Silk Saree',
        category: 'Sarees',
        description: null,
        base_uom: 'PCS',
        is_active: true,
      },
      {
        id: 'dress-1',
        parent_item_id: null,
        category_id: 'category-2',
        name: 'Cotton Dress',
        category: 'Dress',
        description: null,
        base_uom: 'PCS',
        is_active: true,
      },
    ]);

    app.selectRateCategory('Sarees');

    expect(app.itemCategories()).toEqual(['Dress', 'Sarees']);
    expect(app.itemsForRateCategory().map(item => item.name)).toEqual(['Plain Silk Saree']);
  });

  it('creates an item with category, description, and normalized UOM', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.itemForm = {
      name: ' Plain Silk Saree ',
      category_id: 'category-1',
      description: ' Plain silk saree ',
      base_uom: 'pcs',
      default_rate: '',
    };

    app.saveItem();

    expect(postCalls).toContainEqual({
      path: '/items',
      body: {
        name: 'Plain Silk Saree',
        category_id: 'category-1',
        description: 'Plain silk saree',
        base_uom: 'PCS',
        default_rate: null,
      },
    });
    expect(app.items()[0].category).toBe('Sarees');
    expect(app.items()[0].base_uom).toBe('PCS');
  });

  it('creates an item category for the category dropdown', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.itemCategoryForm = { name: ' Thread ' };

    app.saveItemCategory();

    expect(postCalls).toContainEqual({
      path: '/item-categories',
      body: { name: 'Thread' },
    });
    expect(app.categories()).toContainEqual({
      id: 'category-new',
      name: 'Thread',
      is_active: true,
    });
  });

  it('renders managed categories and fixed manufacturing UOM choices', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('test-token');
    app.activePage.set('items');
    app.categories.set([
      { id: 'category-1', name: 'Sarees', is_active: true },
      { id: 'category-2', name: 'Thread', is_active: true },
    ]);
    app.user.set({ id: 'user-1', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.master-data-add')!.click();
    fixture.detectChanges();

    const categorySelect = fixture.nativeElement.querySelector('#drawer-category_id') as HTMLSelectElement;
    const uomSelect = fixture.nativeElement.querySelector('#drawer-base_uom') as HTMLSelectElement;
    expect(Array.from(categorySelect.options).map(option => option.textContent?.trim()))
      .toEqual(['Sarees', 'Thread']);
    expect(Array.from(uomSelect.options).map(option => option.value)).toContain('CONE');
    expect(Array.from(uomSelect.options).map(option => option.value)).toContain('MTR');

    app.itemMasterTab.set('categories');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[aria-label="Available categories"]')).not.toBeNull();
  });

  it('loads the saved party-item rate when the outward party and item are selected', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.outwardForm.party_id = 'party-1';
    app.partyItemRates.set([{
      id: 'rate-1',
      party_id: 'party-1',
      item_id: 'item-1',
      agreed_rate: 160,
      effective_from: '2026-11-01',
      is_active: true,
    }]);
    app.outwardLines = [{
      item_id: 'item-1',
      receipt_line_id: '',
      quantity: 1,
      unit_rate: 0,
      tax_rate: 0,
    }];

    app.onOutwardPartyChange('party-1');
    app.outwardLines[0].item_id = 'item-1';
    app.onOutwardItemChange(app.outwardLines[0]);

    expect(app.outwardLines[0].unit_rate).toBe(160);
  });

  it('lets the legal entity form submit a GSTIN for normalization and validation', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('test-token');
    app.user.set({
      id: 'user-1',
      email: 'admin@example.com',
      display_name: 'Admin',
      role: 'admin',
      is_active: true,
    });
    app.activePage.set('entities');
    app.legalEntityForm = {
      legal_name: 'Kankai Textiles',
      address: '',
      mobile_number: '',
      email: '',
      bank_account_holder: '',
      bank_name: '',
      bank_branch: '',
      bank_account_number: '',
      bank_ifsc: '',
      pan: 'AJGPB2545J',
      gstin: ' 27AJGPB2545J1ZC ',
      entity_type: 'PROPRIETORSHIP',
      status: 'ACTIVE',
    };
    fixture.detectChanges();

    const addButton: HTMLButtonElement = fixture.nativeElement.querySelector('.master-data-add');
    addButton.click();
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.master-data-drawer-form button[type="submit"]');
    expect(button.disabled).toBe(false);

    button.click();
    fixture.detectChanges();

    expect(patchCalls).toEqual([]);
    expect(postCalls).toEqual([{
      path: '/legal-entities',
      body: {
        legal_name: 'Kankai Textiles',
        address: null,
        mobile_number: null,
        email: null,
        bank_account_holder: null,
        bank_name: null,
        bank_branch: null,
        bank_account_number: null,
        bank_ifsc: null,
        pan: 'AJGPB2545J',
        gstin: '27AJGPB2545J1ZC',
        entity_type: 'PROPRIETORSHIP',
        status: 'ACTIVE',
      },
    }]);
  });

  it('creates and previews an invoice and delivery challan with the same lines', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('test-token');
    app.outwardForm = {
      entity_id: 'entity-1',
      party_id: 'party-1',
      document_date: '2026-12-19',
      tax_type: 'CGST_SGST',
      add_brokerage: false,
      broker_id: '',
      brokerage_payer: '',
      brokerage_rate: '',
      notes: '',
    };
    app.activePage.set('outward');
    app.outwardFormOpen.set(true);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Due date');
    app.availableStock.set([{
      receipt_line_id: 'receipt-line-1',
      item_id: null,
      item_name: 'Saree',
      bale_number: '100',
      receipt_number: 'PAR-001',
      receipt_date: '2026-12-18',
      party_id: 'party-1',
      party_name: 'Customer A',
      lr_number: 'LR-001',
      challan_number: 'CH-001',
      challan_date: '2026-12-18',
      received_quantity: 8,
      available_quantity: 8,
      invoice_available_quantity: 8,
      paired_available_quantity: 8,
      item_details: [],
    }]);
    app.items.set([{
      id: 'item-1',
      parent_item_id: null,
      name: 'Saree',
      category_id: 'category-1',
      category: 'Sarees',
      description: null,
      base_uom: 'PCS',
      is_active: true,
    }]);
    app.outwardLines = [
      {
        item_id: 'item-1',
        receipt_line_id: 'receipt-line-1',
        quantity: 2,
        unit_rate: 100,
        tax_rate: 5,
      },
      {
        item_id: app.rejectReturnItemId,
        receipt_line_id: 'receipt-line-1',
        quantity: 1,
        unit_rate: 0,
        tax_rate: 0,
      },
    ];

    app.saveOutwardDocuments();

    expect(postCalls).toEqual([{
      path: '/outward/paired',
      body: {
        entity_id: 'entity-1',
        party_id: 'party-1',
        document_date: '2026-12-19',
        tax_type: 'CGST_SGST',
        add_brokerage: false,
        broker_id: null,
        brokerage_payer: null,
        brokerage_rate: 0,
        notes: null,
        lines: [
          {
            item_id: 'item-1',
            receipt_line_id: 'receipt-line-1',
            quantity: 2,
            unit_rate: 100,
            tax_rate: 5,
            is_reject_return: false,
          },
          {
            item_id: null,
            receipt_line_id: 'receipt-line-1',
            quantity: 1,
            unit_rate: 0,
            tax_rate: 0,
            is_reject_return: true,
          },
        ],
      },
    }]);
    expect(app.outwardDocuments().map(document => document.document_type))
      .toEqual(['SUPPLIER_INVOICE', 'DELIVERY_CHALLAN']);
    expect(app.printDocuments().map(document => document.document_type))
      .toEqual(['SUPPLIER_INVOICE', 'DELIVERY_CHALLAN']);
    expect(app.outwardDocuments()[0].grand_total).toBe(210);
    expect(app.availableStock()[0].paired_available_quantity).toBe(5);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const invoiceTable = root.querySelector('.tax-invoice .tax-line-table');
    expect(invoiceTable?.querySelector('thead')?.textContent).not.toContain('Bale');
    expect(invoiceTable?.querySelector('tbody tr td:nth-child(5)')?.textContent).toBe('2');
    expect(invoiceTable?.querySelector('tbody tr:nth-child(2)')?.textContent).toContain('Reject Return');
    expect(invoiceTable?.querySelector('tbody tr:nth-child(2) td:nth-child(5)')?.textContent).toBe('1');
    expect(invoiceTable?.querySelector('tfoot .tax-col-qty')?.textContent).toContain('3');
    expect(root.querySelector('.outward-print-page:last-child')?.textContent).toContain('DC-2026-KT-0001');
    expect(root.querySelector('.tax-payment-details')?.textContent).toContain('State Bank of India');
    expect(root.querySelector('.tax-payment-details')?.textContent).toContain('123456789012');
    expect(root.querySelector('.tax-payment-details')?.textContent).toContain('SBIN0001234');
    expect(root.querySelector('.outward-print-page:last-child .challan-title h1')?.textContent)
      .toContain('DELIVERY CHALLAN');
    expect(root.querySelector('.outward-print-page:last-child .challan-party-grid')?.textContent)
      .toContain('Supplier');
    expect(root.querySelector('.outward-print-page:last-child .challan-total-row')?.textContent)
      .toContain('3');
    expect(root.textContent).toContain('Print / Save as PDF');

    const documents = app.outwardDocuments();
    getResponses['/outward/invoice-1'] = documents;
    getResponses['/outward/deleted'] = documents;
    getResponses['/outward/stock'] = [{ ...app.availableStock()[0], paired_available_quantity: 8 }];
    const originalConfirm = window.confirm;
    window.confirm = () => true;
    app.deleteOutwardDocument(documents[0]);
    window.confirm = originalConfirm;
    expect(deleteCalls).toContain('/outward/invoice-1');
    expect(app.outwardDocuments()).toEqual([]);
    expect(app.printDocuments()).toEqual([]);
    expect(app.availableStock()[0].paired_available_quantity).toBe(8);

    app.toggleDeletedOutward();
    expect(app.deletedOutwardDocuments()).toEqual(documents);
    getResponses['/outward/challan-1/restore'] = documents;
    app.restoreOutwardDocument(documents[1]);
    expect(app.outwardDocuments()).toEqual(documents);
    expect(app.deletedOutwardDocuments()).toEqual([]);
  });

  it('shows a restore conflict without removing the deleted documents', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const document = { id: 'invoice-1' } as OutwardDocument;
    app.deletedOutwardDocuments.set([document]);
    vi.spyOn(TestBed.inject(ApiService), 'post').mockReturnValue(
      throwError(() => ({ error: { detail: 'Not enough available quantity to restore' } })),
    );

    app.restoreOutwardDocument(document);

    expect(app.error()).toContain('Not enough available quantity');
    expect(app.deletedOutwardDocuments()).toEqual([document]);
    expect(app.outwardChanging()).toBe(false);
  });

  it('filters items by bale and auto-fills the only linked item quantity and rate', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.outwardForm.party_id = 'party-1';
    app.outwardForm.document_date = '2026-12-19';
    app.items.set([
      {
        id: 'item-1',
        parent_item_id: null,
        category_id: 'category-1',
        name: 'Butta Patti',
        category: 'Sarees',
        description: null,
        base_uom: 'PCS',
        is_active: true,
      },
      {
        id: 'item-2',
        parent_item_id: null,
        category_id: 'category-1',
        name: 'Hakoba',
        category: 'Sarees',
        description: null,
        base_uom: 'PCS',
        is_active: true,
      },
    ]);
    app.partyItemRates.set([{
      party_id: 'party-1',
      item_id: 'item-2',
      agreed_rate: 75,
      effective_from: '2026-01-01',
      is_active: true,
    }]);
    app.availableStock.set([
      {
        receipt_line_id: 'multi-bale',
        item_id: null,
        item_name: 'Saree',
        bale_number: '100',
        receipt_number: 'PAR-001',
        receipt_date: '2026-12-18',
        party_id: 'party-1',
        party_name: 'Customer A',
        lr_number: 'LR-001',
        challan_number: 'CH-001',
        challan_date: '2026-12-18',
        received_quantity: 7,
        available_quantity: 7,
        invoice_available_quantity: 7,
        paired_available_quantity: 7,
        item_details: [
          {
            item_id: 'item-1',
            item_name: 'Butta Patti',
            quantity: 3,
            invoice_available_quantity: 3,
            delivery_available_quantity: 3,
            paired_available_quantity: 3,
          },
          {
            item_id: 'item-2',
            item_name: 'Hakoba',
            quantity: 4,
            invoice_available_quantity: 4,
            delivery_available_quantity: 4,
            paired_available_quantity: 4,
          },
        ],
      },
      {
        receipt_line_id: 'single-bale',
        item_id: null,
        item_name: 'Saree',
        bale_number: '101',
        receipt_number: 'PAR-002',
        receipt_date: '2026-12-18',
        party_id: 'party-1',
        party_name: 'Customer A',
        lr_number: 'LR-002',
        challan_number: 'CH-002',
        challan_date: '2026-12-18',
        received_quantity: 4,
        available_quantity: 4,
        invoice_available_quantity: 4,
        paired_available_quantity: 4,
        item_details: [{
          item_id: 'item-2',
          item_name: 'Hakoba',
          quantity: 4,
          invoice_available_quantity: 4,
          delivery_available_quantity: 4,
          paired_available_quantity: 4,
        }],
      },
    ]);
    app.outwardLines = [{
      item_id: '',
      receipt_line_id: 'multi-bale',
      quantity: 1,
      unit_rate: 0,
      tax_rate: 0,
    }];
    app.onOutwardReceiptLineChange(app.outwardLines[0]);

    expect(app.outwardLines[0].item_id).toBe('');
    expect(app.itemsForOutwardLine(app.outwardLines[0]).map(item => item.name))
      .toEqual(['Butta Patti', 'Hakoba']);
    app.outwardLines[0].item_id = 'item-2';
    app.onOutwardItemChange(app.outwardLines[0]);
    expect(app.outwardLines[0].quantity).toBe(4);
    expect(app.outwardLines[0].unit_rate).toBe(75);

    app.outwardLines = [{
      item_id: '',
      receipt_line_id: 'single-bale',
      quantity: 1,
      unit_rate: 0,
      tax_rate: 0,
    }];
    app.onOutwardReceiptLineChange(app.outwardLines[0]);
    expect(app.outwardLines[0].item_id).toBe('item-2');
    expect(app.outwardLines[0].quantity).toBe(4);
    expect(app.outwardLines[0].unit_rate).toBe(75);

    app.outwardLines[0].item_id = app.rejectReturnItemId;
    app.outwardLines[0].unit_rate = 75;
    app.outwardLines[0].tax_rate = 5;
    app.onOutwardItemChange(app.outwardLines[0]);
    expect(app.outwardLines[0].quantity).toBe(1);
    expect(app.outwardLines[0].unit_rate).toBe(0);
    expect(app.outwardLines[0].tax_rate).toBe(0);
  });

  it('adds a party from the left panel and updates the party list', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.partyForm = {
      name: '  New Customer  ',
      country_code: '+91',
      phone: '1234567890',
      address: ' Main Road ',
      gst_number: '22aaaaa0000a1z5',
    };
    app.saveParty();

    expect(postCalls).toEqual([{
      path: '/parties',
      body: {
        name: 'New Customer',
        phone: '+911234567890',
        address: 'Main Road',
        gst_number: '22AAAAA0000A1Z5',
      },
    }]);
    expect(app.parties()).toEqual([{
      id: 'party-new',
      name: 'New Customer',
      phone: '+911234567890',
      address: 'Main Road',
      gst_number: '22AAAAA0000A1Z5',
      is_active: true,
    }]);
    expect(app.partyForm).toEqual({ name: '', country_code: '+91', phone: '', address: '', gst_number: '' });
    expect(app.success()).toBe('Party added: New Customer');
  });

  it('rejects an invalid party contact number', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.partyForm = {
      name: 'Invalid Contact',
      country_code: '+91',
      phone: '98765ABC',
      address: '',
      gst_number: '',
    };

    app.saveParty();

    expect(postCalls).toEqual([]);
    expect(app.error()).toBe('Enter a valid contact number');
  });

  it('lets an admin edit a party and updates the saved party list', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.user.set({
      id: 'user-1',
      email: 'admin@example.com',
      display_name: 'Admin',
      role: 'admin',
      is_active: true,
    });
    app.parties.set([{
      id: 'party-1',
      name: 'Old Customer',
      phone: null,
      address: null,
      gst_number: null,
      is_active: true,
    }]);

    app.editParty('party-1');
    app.partyForm = {
      name: ' Updated Customer ',
      country_code: '+91',
      phone: '9876543210',
      address: ' New Road ',
      gst_number: '22bbbbb0000b1z5',
    };
    app.saveParty();

    expect(patchCalls).toEqual([{
      path: '/parties/party-1',
      body: {
        name: 'Updated Customer',
        phone: '+919876543210',
        address: 'New Road',
        gst_number: '22BBBBB0000B1Z5',
      },
    }]);
    expect(app.parties()[0].name).toBe('Updated Customer');
    expect(app.editingPartyId()).toBeNull();
    expect(app.success()).toBe('Party updated: Updated Customer');
  });

  it('adds and edits factories with their address', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.user.set({
      id: 'user-1',
      email: 'admin@example.com',
      display_name: 'Admin',
      role: 'admin',
      is_active: true,
    });
    app.factories.set([{
      id: 'factory-1',
      name: 'Existing Factory',
      address: null,
      is_active: true,
    }]);

    app.factoryForm = { name: ' New Factory ', address: ' Main Road ' };
    app.saveFactory();
    expect(postCalls).toEqual([{
      path: '/factories',
      body: { name: 'New Factory', address: 'Main Road' },
    }]);
    expect(app.factories().map(factory => factory.name)).toContain('New Factory');

    app.editFactory('factory-new');
    app.factoryForm = { name: ' Updated Factory ', address: ' New Road ' };
    app.saveFactory();

    expect(patchCalls).toEqual([{
      path: '/factories/factory-new',
      body: { name: 'Updated Factory', address: 'New Road' },
    }]);
    expect(app.factories().find(factory => factory.id === 'factory-new')).toEqual({
      id: 'factory-new',
      name: 'Updated Factory',
      address: 'New Road',
      is_active: true,
    });
    expect(app.success()).toBe('Factory updated: Updated Factory');
  });

  it('records an inward receipt without opening another workflow', () => {
    getResponses['/items'] = [
      {
        id: 'item-1',
        parent_item_id: null,
        category_id: 'category-1',
        name: 'BUTTA Patti',
        category: 'Sarees',
        description: null,
        base_uom: 'PCS',
        is_active: true,
      },
      {
        id: 'item-2',
        parent_item_id: null,
        category_id: 'category-1',
        name: 'Hakoba',
        category: 'Sarees',
        description: null,
        base_uom: 'PCS',
        is_active: true,
      },
    ];
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('test-token');
    app.loadData();
    app.openModal();
    fixture.detectChanges();
    app.form.party_id = 'party-1';
    app.form.factory_id = 'factory-1';
    app.form.lr_number = 'LR-001';
    app.form.lr_date = '';
    app.form.bale_number = '100';
    app.form.quantity_received = 8;
    app.form.total_item_quantity = 8;
    app.form.challan_number = 'CH-001';
    app.form.challan_date = '2026-12-18';
    app.form.program_allocation = true;
    app.form.item_details = [
      { item_id: 'item-1', quantity: 3 },
      { item_id: 'item-2', quantity: 5 },
    ];
    app.saveReceipt();

    expect(postCalls).toEqual([{
      path: '/receipts',
      body: {
        party_id: 'party-1',
        factory_id: 'factory-1',
        receipt_date: app.form.receipt_date,
        lr_number: 'LR-001',
        lr_date: null,
        saree_description: null,
        challan_number: 'CH-001',
        challan_date: '2026-12-18',
        total_item_quantity: 8,
        notes: null,
        lines: [{
          item_id: null,
          bale_number: '100',
          quantity_received: 8,
          item_details: [
            { item_id: 'item-1', quantity: 3 },
            { item_id: 'item-2', quantity: 5 },
          ],
        }],
      },
    }]);
    expect(app.modal()).toBe(false);
    expect(app.success()).toBe('Inward recorded: RCV-001');
  });

  function openInward() {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('test-token');
    app.openModal();
    Object.assign(app.form, {
      factory_id: 'factory-1', lr_number: 'LR-001', lr_date: '2026-12-26', bale_number: '303', total_item_quantity: 250,
    });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const toggle = root.querySelector('input[name="programAllocation"]') as HTMLInputElement;
    return { fixture, app, root, toggle };
  }

  it('saves an inward parcel without a party or program allocation', () => {
    const { app, root, toggle } = openInward();
    expect(toggle.checked).toBe(false);
    expect(root.querySelector('.program-table')).toBeNull();

    app.saveReceipt();

    expect(postCalls[0].body).toMatchObject({
      party_id: null, total_item_quantity: 250, lines: [{ bale_number: '303', quantity_received: 1, item_details: [] }],
    });
  });

  it('names the missing mandatory inward fields', () => {
    const { app } = openInward();
    app.form.lr_number = '';
    app.form.total_item_quantity = null;

    app.saveReceipt();

    expect(app.error()).toBe('Complete the required fields: LR Number, Received Quantity.');
    expect(postCalls).toEqual([]);
  });

  it('allows partial program allocation and shows the live summary', () => {
    const { fixture, app, root, toggle } = openInward();
    toggle.click();
    app.addProgramRow(app.form);
    app.form.item_details = [{ item_id: 'item-1', quantity: 100 }, { item_id: 'item-2', quantity: 120 }];
    toggle.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(Array.from(root.querySelectorAll('.program-summary dd')).map(cell => cell.textContent))
      .toEqual(['250', '220', '30']);

    app.saveReceipt();
    expect(postCalls[0].body).toMatchObject({
      lines: [{ item_details: [{ item_id: 'item-1', quantity: 100 }, { item_id: 'item-2', quantity: 120 }] }],
    });
  });

  it('blocks a program quantity above the received quantity', () => {
    const { app, toggle } = openInward();
    toggle.click();
    app.form.item_details = [{ item_id: 'item-1', quantity: 251 }];

    app.saveReceipt();

    expect(app.error()).toBe('Programmed quantity (251) cannot exceed received quantity (250).');
    expect(postCalls).toEqual([]);
  });

  it('confirms before discarding program rows when the toggle is switched off', () => {
    const { app, toggle } = openInward();
    toggle.click();
    app.form.item_details = [{ item_id: 'item-1', quantity: 100 }];
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    toggle.click();
    expect(toggle.checked).toBe(true);
    expect(app.form.program_allocation).toBe(true);
    expect(app.form.item_details).toHaveLength(1);

    confirm.mockReturnValue(true);
    toggle.click();
    expect(app.form.program_allocation).toBe(false);
    expect(app.form.item_details).toEqual([]);
    expect(confirm).toHaveBeenCalledTimes(2);
    confirm.mockRestore();
  });

  it('prefills the default program rate unless the party has its own rate', () => {
    const app = TestBed.createComponent(App).componentInstance;
    app.items.set([{
      id: 'item-1', parent_item_id: null, category_id: 'category-1', name: 'Hakoba', category: 'Sarees',
      description: null, base_uom: 'PCS', default_rate: 40, is_active: true,
    }]);
    const line = { item_id: 'item-1', receipt_line_id: '', quantity: 1, unit_rate: 0, tax_rate: 0 };
    app.outwardForm.party_id = 'party-1';
    app.outwardLines = [line];

    app.onOutwardDateChange();
    expect(app.outwardLines[0].unit_rate).toBe(40);

    app.partyItemRates.set([{ party_id: 'party-1', item_id: 'item-1', agreed_rate: 55, effective_from: '2026-01-01', is_active: true }]);
    app.onOutwardDateChange();
    expect(app.outwardLines[0].unit_rate).toBe(55);
  });

  it('updates all editable details of an existing inward parcel', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const receipt: Receipt = {
      id: 'receipt-1',
      receipt_number: 'RCV-001',
      factory_id: 'factory-1',
      party_id: 'party-1',
      receipt_date: '2026-12-18',
      lr_number: 'LR-001',
      challan_number: 'CH-OLD',
      challan_date: '2026-12-18',
      notes: null,
      lines: [{
        id: 'line-1',
        item_id: 'item-1',
        bale_number: '100',
        quantity_received: 8,
        item_details: [],
      }],
    };
    app.receipts.set([receipt]);
    app.openChallanEditor(receipt);
    app.editReceiptForm = {
      party_id: 'party-2',
      factory_id: 'factory-2',
      item_id: 'item-2',
      receipt_date: '2026-12-20',
      lr_number: ' LR-UPDATED ',
      lr_date: null,
      saree_description: '',
      challan_number: ' CH-001 ',
      challan_date: '2026-12-19',
      quantity_received: 10,
      total_item_quantity: 12,
      bale_number: ' 101 ',
      notes: ' Corrected entry ',
      program_allocation: false,
      item_details: [],
    };
    const originalConfirm = window.confirm;
    window.confirm = () => true;
    app.saveChallan();
    window.confirm = originalConfirm;

    expect(putCalls).toEqual([{
      path: '/receipts/receipt-1',
      body: {
        party_id: 'party-2',
        factory_id: 'factory-2',
        receipt_date: '2026-12-20',
        lr_number: 'LR-UPDATED',
        lr_date: null,
        saree_description: null,
        challan_number: 'CH-001',
        challan_date: '2026-12-19',
        total_item_quantity: 12,
        notes: 'Corrected entry',
        lines: [{
          item_id: 'item-2',
          bale_number: '101',
          quantity_received: 10,
          item_details: [],
        }],
      },
    }]);
    expect(app.receipts()[0].challan_number).toBe('CH-001');
    expect(app.receipts()[0].lr_number).toBe('LR-UPDATED');
    expect(app.editingReceiptId()).toBeNull();
    expect(app.success()).toBe('Inward parcel updated: RCV-001');
  });

  it('deletes an inward parcel after confirmation', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const receipt: Receipt = {
      id: 'receipt-1',
      receipt_number: 'RCV-001',
      factory_id: 'factory-1',
      party_id: 'party-1',
      receipt_date: '2026-12-18',
      lr_number: 'LR-001',
      challan_number: null,
      challan_date: null,
      notes: null,
      lines: [{
        id: 'line-1',
        item_id: 'item-1',
        bale_number: '100',
        quantity_received: 8,
        item_details: [],
      }],
    };
    app.receipts.set([receipt]);
    app.openChallanEditor(receipt);

    const originalConfirm = window.confirm;
    window.confirm = () => true;
    app.deleteParcel();
    window.confirm = originalConfirm;

    expect(deleteCalls).toEqual(['/receipts/receipt-1']);
    expect(app.receipts()).toEqual([]);
    expect(app.editingReceiptId()).toBeNull();
    expect(app.success()).toBe('Inward parcel deleted: RCV-001');
  });

  it('shows bale quantities but hides item breakdowns from inward and Home previews', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('test-token');
    app.activePage.set('inward');
    app.receipts.set([{
      id: 'receipt-1',
      receipt_number: 'RCV-001',
      factory_id: 'factory-1',
      party_id: 'party-1',
      receipt_date: '2026-12-18',
      lr_number: 'LR-001',
      challan_number: null,
      challan_date: null,
      notes: null,
      lines: [
        {
          id: 'line-1',
          item_id: null,
          bale_number: '100',
          quantity_received: 8,
          item_details: [{ id: 'detail-1', item_id: 'item-1', item_name: 'Hakoba', quantity: 3 }],
        },
        { id: 'line-2', item_id: 'item-1', bale_number: '101', quantity_received: 5, item_details: [] },
      ],
    }]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const bales = Array.from(root.querySelectorAll('.bale-quantity-display'))
      .map(element => element.textContent?.trim());
    expect(bales).toEqual(['100 × 8', '101 × 5']);
    expect(root.textContent).not.toContain('Hakoba');
    expect(Array.from(root.querySelectorAll('th')).map(element => element.textContent?.trim())).not.toContain('Items');

    app.activePage.set('home');
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Hakoba');
  });
});
