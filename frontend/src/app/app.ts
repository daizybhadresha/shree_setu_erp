import { Component, computed, inject, signal, ViewChild, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePlus, LucideUsersRound } from '@lucide/angular';
import { forkJoin } from 'rxjs';
import {
  ApiService,
  AvailableStock,
  Broker,
  BrokerLedger,
  BrokerLedgerEntry,
  Factory,
  InventoryDashboard,
  Item,
  LegalEntity,
  OutwardDocument,
  PairedOutwardResponse,
  ParcelDetail,
  ParcelRegister,
  Party,
  PartyItemRate,
  Receipt,
  User,
} from './api.service';
import {
  MasterDataEntry,
  MasterDataField,
  MasterDataColumn,
  MasterDataPanelComponent,
} from './master-data-panel.component';

type PageId = 'home' | 'inventory' | 'inward' | 'outward' | 'parties' | 'brokers' | 'factories' | 'entities' | 'items';
type OutwardDocumentType = OutwardDocument['document_type'];
type ManagedMasterKind = 'party' | 'broker' | 'entity' | 'item';
type InventoryFilterKey = 'challan' | 'party' | 'quantity' | 'program' | 'invoice' | 'dc';
type InventorySortKey = InventoryFilterKey;

interface OutwardFormLine {
  item_id: string;
  receipt_line_id: string;
  quantity: number;
  unit_rate: number;
  tax_rate: number;
}

interface ReceiptItemFormLine {
  item_id: string;
  quantity: number | null;
}

interface InwardForm {
  party_id: string;
  factory_id: string;
  item_id: string | null;
  receipt_date: string;
  lr_number: string;
  lr_date: string;
  bale_number: string;
  quantity_received: number | null;
  total_item_quantity: number | null;
  challan_number: string;
  challan_date: string;
  saree_description: string;
  notes: string;
  program_allocation: boolean;
  item_details: ReceiptItemFormLine[];
}

const inventoryFilterKeys: InventoryFilterKey[] = [
  'challan', 'party', 'quantity', 'program', 'invoice', 'dc',
];

function emptyInventoryFilters(): Record<InventoryFilterKey, string[]> {
  return { challan: [], party: [], quantity: [], program: [], invoice: [], dc: [] };
}

function emptyInventoryFilterQueries(): Record<InventoryFilterKey, string> {
  return { challan: '', party: '', quantity: '', program: '', invoice: '', dc: '' };
}

function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function newInwardForm(): InwardForm {
  return {
    party_id: '',
    factory_id: '',
    item_id: null,
    receipt_date: localToday(),
    lr_number: '',
    lr_date: '',
    bale_number: '',
    quantity_received: 1,
    total_item_quantity: null,
    challan_number: '',
    challan_date: '',
    saree_description: '',
    notes: '',
    program_allocation: false,
    item_details: [],
  };
}

function isBlankProgramRow(row: ReceiptItemFormLine): boolean {
  return !row.item_id && !row.quantity && row.quantity !== 0;
}

function isPositiveInteger(value: unknown): boolean {
  return Number.isInteger(Number(value)) && Number(value) > 0;
}

@Component({
  imports: [CommonModule, FormsModule, MasterDataPanelComponent, LucidePlus, LucideUsersRound],
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App {
  private readonly api = inject(ApiService);
  @ViewChild('partyPanel') partyPanel?: MasterDataPanelComponent;
  readonly activePage = signal<PageId>('home');
  readonly token = signal(localStorage.getItem('shree_setu_token'));
  readonly user = signal<User | null>(this.readStoredUser());
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly modal = signal(false);
  readonly search = signal('');
  readonly partySaving = signal(false);
  readonly editingPartyId = signal<string | null>(null);
  readonly partyTab = signal<'overview' | 'rates'>('overview');
  readonly itemSaving = signal(false);
  readonly editingItemId = signal<string | null>(null);
  readonly factorySaving = signal(false);
  readonly editingFactoryId = signal<string | null>(null);
  readonly brokerSaving = signal(false);
  readonly brokerTab = signal<'overview' | 'ledger'>('overview');
  readonly brokerLedger = signal<BrokerLedger | null>(null);
  readonly selectedBrokerId = signal('');
  readonly brokerLedgerLoading = signal(false);
  readonly allBrokerLedgers = signal<Array<{ broker: Broker; ledger: BrokerLedger }>>([]);
  readonly selectedBrokerIds = signal<string[]>([]);
  readonly editingBrokerId = signal<string | null>(null);
  readonly editingReceiptId = signal<string | null>(null);
  readonly challanSaving = signal(false);
  readonly legalEntitySaving = signal(false);
  readonly editingLegalEntityId = signal<string | null>(null);
  readonly outwardSaving = signal(false);
  readonly outwardFormOpen = signal(false);
  readonly outwardChanging = signal(false);
  readonly showDeletedOutward = signal(false);
  readonly deletedOutwardDocuments = signal<OutwardDocument[]>([]);
  readonly printDocuments = signal<OutwardDocument[]>([]);
  readonly rejectReturnItemId = '__reject_return__';
  readonly selectedRatePartyId = signal('');
  readonly partyItemRates = signal<PartyItemRate[]>([]);
  readonly selectedRateItemId = signal('');
  readonly rateSaving = signal(false);
  readonly inventoryDashboard = signal<InventoryDashboard | null>(null);
  readonly inventoryLoading = signal(false);
  readonly inventoryDetailLoading = signal(false);
  readonly selectedParcel = signal<ParcelDetail | null>(null);
  readonly inventorySearch = signal('');
  readonly inventoryFilters = signal<Record<InventoryFilterKey, string[]>>(emptyInventoryFilters());
  readonly inventoryFilterQueries = signal<Record<InventoryFilterKey, string>>(emptyInventoryFilterQueries());
  readonly inventorySortKey = signal<InventorySortKey>('challan');
  readonly inventorySortDirection = signal<'asc' | 'desc'>('asc');
  readonly inventoryPage = signal(1);
  readonly inventoryPageSize = signal(10);

  organisation = localStorage.getItem('shree_setu_org') ?? '';
  loginEmail = '';
  loginPassword = '';
  loginBusy = false;
  partyForm = { name: '', country_code: '+91', phone: '', address_line: '', city: '', state: '', pincode: '', gst_number: '' };
  itemForm = { name: '', default_rate: '' as string | number };
  partyItemRateForm = {
    agreed_rate: '',
    effective_from: new Date().toISOString().slice(0, 10),
    is_active: true,
  };
  factoryForm = { name: '', address_line: '', city: '', state: '', pincode: '' };
  brokerForm = { name: '', country_code: '+91', phone: '', address_line: '', city: '', state: '', pincode: '', default_brokerage_rate: 2 };
  brokerPaymentForm = { entry_date: new Date().toISOString().slice(0, 10), amount: '', reference: '', notes: '' };
  legalEntityForm = {
    legal_name: '',
    address_line: '',
    city: '',
    state: '',
    pincode: '',
    mobile_number: ''
    email: '',
    bank_account_holder: '',
    bank_name: '',
    bank_branch: '',
    bank_account_number: '',
    bank_ifsc: '',
    pan: '',
    gstin: '',
    entity_type: 'PRIVATE_LIMITED_COMPANY',
    status: 'ACTIVE',
  };
  outwardForm = {
    entity_id: '',
    party_id: '',
    document_date: new Date().toISOString().slice(0, 10),
    tax_type: 'CGST_SGST' as 'NONE' | 'CGST_SGST' | 'IGST',
    add_brokerage: false,
    broker_id: '' as string,
    brokerage_payer: '' as '' | 'PARTY' | 'COMPANY',
    brokerage_rate: '' as string | number,
    notes: '',
  };
  outwardLines: OutwardFormLine[] = [this.newOutwardLine()];
  challanForm = { challan_number: '', challan_date: '' };
  editReceiptForm = newInwardForm();
  partyFields: MasterDataField[] = [];
  readonly partyColumns: MasterDataColumn[] = [
    { key: 'mobile', label: 'Mobile' },
    { key: 'gstin', label: 'GSTIN' },
    { key: 'address', label: 'Address' },
  ];
  readonly brokerColumns: MasterDataColumn[] = [
    { key: 'mobile', label: 'Mobile' },
    { key: 'address', label: 'Address' },
    { key: 'brokerage_rate', label: 'Brokerage' },
  ];
  readonly factoryColumns: MasterDataColumn[] = [
    { key: 'address', label: 'Address' },
  ];
  readonly legalEntityColumns: MasterDataColumn[] = [
    { key: 'pan', label: 'PAN' },
    { key: 'gstin', label: 'GSTIN' },
    { key: 'entity_type', label: 'Entity type' },
  ];
  readonly itemColumns: MasterDataColumn[] = [
    { key: 'default_rate', label: 'Default rate (₹)', filterType: 'number' },
  ];
  { key: 'pincode', label: 'PIN code', type: 'text', maxLength: 6, pattern: '[0-9]{6}', placeholder: '6-digit PIN code' },
readonly factoryFields: MasterDataField[] = [
    { key: 'name', label: 'Factory name *', type: 'text', required: true, maxLength: 160, placeholder: 'Factory name' },
    { key: 'pincode', label: 'PIN code', type: 'text', maxLength: 6, pattern: '[0-9]{6}', placeholder: '6-digit PIN code' },
    { key: 'address_line', label: 'Address line / area', type: 'textarea', placeholder: 'Building, street, area' },
    { key: 'city', label: 'City', type: 'text', maxLength: 120, placeholder: 'City' },
    { key: 'state', label: 'State', type: 'text', maxLength: 120, placeholder: 'State' },  ];
  readonly countryCodeOptions = [
    { value: '+91', label: 'India (+91)' },
    { value: '+1', label: 'United States / Canada (+1)' },
    { value: '+44', label: 'United Kingdom (+44)' },
    { value: '+971', label: 'United Arab Emirates (+971)' },
    { value: '+65', label: 'Singapore (+65)' },
    { value: '+61', label: 'Australia (+61)' },
    { value: '+49', label: 'Germany (+49)' },
    { value: '+33', label: 'France (+33)' },
  ];
  { key: 'pincode', label: 'PIN code', type: 'text', maxLength: 6, pattern: '[0-9]{6}', placeholder: '6-digit PIN code' },
readonly brokerFields: MasterDataField[] = [
    { key: 'name', label: 'Broker name *', type: 'text', required: true, maxLength: 200, placeholder: 'Broker name' },
    { key: 'default_brokerage_rate', label: 'Default brokerage %', type: 'number', required: true, placeholder: '2.00' },
    {
      key: 'phone',
      label: 'Contact number',
      type: 'phone',
      required: false,
      maxLength: 20,
      placeholder: '9876543210',
      pattern: '[0-9 ()-]{6,20}',
      countryCodeKey: 'country_code',
      options: this.countryCodeOptions,
    },
    { key: 'pincode', label: 'PIN code', type: 'text', maxLength: 6, pattern: '[0-9]{6}', placeholder: '6-digit PIN code' },
    { key: 'address_line', label: 'Address line / area', type: 'textarea', placeholder: 'Building, street, area' },
    { key: 'city', label: 'City', type: 'text', maxLength: 120, placeholder: 'City' },
    { key: 'state', label: 'State', type: 'text', maxLength: 120, placeholder: 'State' },  ];
  { key: 'pincode', label: 'PIN code', type: 'text', maxLength: 6, pattern: '[0-9]{6}', placeholder: '6-digit PIN code', optionalLabel: 'Optional' },
readonly legalEntityFields: MasterDataField[] = [
    { key: 'legal_name', label: 'Legal name *', type: 'text', required: true, maxLength: 200, placeholder: 'Registered legal name' },
    { key: 'pincode', label: 'PIN code', type: 'text', maxLength: 6, pattern: '[0-9]{6}', placeholder: '6-digit PIN code', optionalLabel: 'Optional' },
    { key: 'address_line', label: 'Address line / area', type: 'textarea', placeholder: 'Building, street, area', optionalLabel: 'Optional' },
    { key: 'city', label: 'City', type: 'text', maxLength: 120, placeholder: 'City', optionalLabel: 'Optional' },
    { key: 'state', label: 'State', type: 'text', maxLength: 120, placeholder: 'State', optionalLabel: 'Optional' },    { key: 'mobile_number', label: 'Mobile number', type: 'text', maxLength: 40, placeholder: '+91 9876543210', optionalLabel: 'Optional' },
    { key: 'email', label: 'Email', type: 'text', maxLength: 254, placeholder: 'accounts@company.com', optionalLabel: 'Optional' },
    { key: 'bank_account_holder', label: 'Bank account holder', type: 'text', maxLength: 200, placeholder: 'Account holder name', optionalLabel: 'Optional' },
    { key: 'bank_name', label: 'Bank name', type: 'text', maxLength: 160, placeholder: 'State Bank of India', optionalLabel: 'Optional' },
    { key: 'bank_branch', label: 'Bank branch', type: 'text', maxLength: 120, placeholder: 'Surat Main Branch', optionalLabel: 'Optional' },
    { key: 'bank_account_number', label: 'Bank account number', type: 'text', maxLength: 80, placeholder: 'Account number', optionalLabel: 'Optional' },
    { key: 'bank_ifsc', label: 'Bank IFSC', type: 'text', maxLength: 11, placeholder: 'SBIN0001234', optionalLabel: 'Optional' },
    { key: 'pan', label: 'PAN *', type: 'text', required: true, maxLength: 10, placeholder: 'ABCDE1234F' },
    { key: 'gstin', label: 'GSTIN', type: 'text', maxLength: 15, placeholder: '22ABCDE1234F1Z5', optionalLabel: 'Optional' },
    { key: 'entity_type', label: 'Entity type *', type: 'text', required: true, maxLength: 80, placeholder: 'PRIVATE_LIMITED_COMPANY or custom' },
    {
      key: 'status',
      label: 'Status *',
      type: 'select',
      required: true,
      options: [
        { value: 'ACTIVE', label: 'Active' },
        { value: 'INACTIVE', label: 'Inactive' },
      ],
    },
  ];
  get itemFields(): MasterDataField[] {
    return [
      { key: 'name', label: 'Program type name *', type: 'text', required: true, maxLength: 160, placeholder: 'Hakoba' },
      {
        key: 'default_rate',
        label: 'Default rate (₹)',
        type: 'number',
        min: 0,
        step: 0.01,
        placeholder: '0.00',
        optionalLabel: 'Optional',
      },
    ];
  }

  parties = signal<Party[]>([]);
  brokers = signal<Broker[]>([]);
  legalEntities = signal<LegalEntity[]>([]);
  factories = signal<Factory[]>([]);
  receipts = signal<Receipt[]>([]);
  readonly editingReceiptFactoryId = computed(() =>
    this.receipts().find(receipt => receipt.id === this.editingReceiptId())?.factory_id);
  readonly editingReceipt = computed(() =>
    this.receipts().find(receipt => receipt.id === this.editingReceiptId()));
  outwardDocuments = signal<OutwardDocument[]>([]);
  availableStock = signal<AvailableStock[]>([]);
  items = signal<Item[]>([]);

  form = newInwardForm();

  readonly filteredReceipts = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.receipts().filter(receipt => {
      const details = receipt.lines
        .map(line => `${line.bale_number} ${line.item_details.map(detail => detail.item_name).join(' ')}`)
        .join(' ');
      const searchText = `${receipt.receipt_number} ${this.partyName(receipt.party_id)} ${receipt.lr_number} `
        + `${receipt.challan_number ?? ''} ${details}`;
      return searchText.toLowerCase().includes(query);
    });
  });
  readonly inventoryMetrics = computed(() => this.inventoryDashboard()?.metrics ?? {
    total_quantity_received: 0,
    total_quantity_programmed: 0,
    total_invoice_generated: 0,
    total_dc_generated: 0,
  });
  readonly inventoryFilteredRows = computed(() => {
    const query = this.inventorySearch().trim().toLowerCase();
    const filters = this.inventoryFilters();
    const rows = (this.inventoryDashboard()?.parcels ?? []).filter(row => {
      if (query && !row.search_text.toLowerCase().includes(query)) return false;
      return inventoryFilterKeys.every(key => {
        const selected = filters[key];
        return !selected.length || selected.includes(this.inventoryFilterValue(row, key));
      });
    });
    const key = this.inventorySortKey();
    const direction = this.inventorySortDirection() === 'asc' ? 1 : -1;
    return [...rows].sort((left, right) => {
      const comparison = key === 'quantity'
        ? left.quantity - right.quantity
        : this.inventoryFilterValue(left, key).localeCompare(
            this.inventoryFilterValue(right, key),
            undefined,
            { numeric: true, sensitivity: 'base' },
          );
      return comparison * direction;
    });
  });
  readonly inventoryPageCount = computed(() =>
    Math.max(1, Math.ceil(this.inventoryFilteredRows().length / this.inventoryPageSize()))
  );
  readonly inventoryPagedRows = computed(() => {
    const page = Math.min(this.inventoryPage(), this.inventoryPageCount());
    const start = (page - 1) * this.inventoryPageSize();
    return this.inventoryFilteredRows().slice(start, start + this.inventoryPageSize());
  });
  readonly inventoryResultStart = computed(() =>
    this.inventoryFilteredRows().length ? (Math.min(this.inventoryPage(), this.inventoryPageCount()) - 1) * this.inventoryPageSize() + 1 : 0
  );
  readonly inventoryResultEnd = computed(() =>
    Math.min(this.inventoryResultStart() + this.inventoryPagedRows().length - 1, this.inventoryFilteredRows().length)
  );
  readonly inventoryActiveFilterCount = computed(() =>
    Object.values(this.inventoryFilters()).reduce((count, values) => count + values.length, 0)
  );
  private formatAddress(record: { address_line?: string | null; city?: string | null; state?: string | null; pincode?: string | null; address?: string | null }): string {
    const parts = [record.address_line, record.city, record.state, record.pincode].map(value => value?.trim()).filter((value): value is string => Boolean(value));
    return parts.join(', ') || record.address || '';
  }

  readonly partyPanelEntries = computed<MasterDataEntry[]>(() =>
    this.parties().map(party => ({
      id: party.id,
      name: party.name,
      values: {
        mobile: party.phone ?? '—',
        gstin: party.gst_number ?? '—',
        address: this.formatAddress(party) || '—',
      },
      status: party.is_active ? 'Active' : 'Inactive',
      searchValues: Object.values(party),
      details: [
        party.phone,
        party.gst_number ? `GSTIN ${party.gst_number}` : null,
      ]
        .filter((detail): detail is string => Boolean(detail))
        .join(' · '),
    })));
  readonly companyBrokerageAccrued = computed(() =>
    this.brokerLedgerEntries()
      .filter(entry => entry.entry_type === 'ACCRUAL')
      .reduce((total, entry) => total + Number(entry.signed_amount), 0)
  );
  readonly partyBrokeragePaid = computed(() =>
    this.brokerLedgerEntries()
      .filter(entry => entry.entry_type === 'PARTY_PAID')
      .reduce((total, entry) => total + Number(entry.brokerage_amount), 0)
  );
  readonly brokerPaymentsTotal = computed(() =>
    this.brokerLedgerEntries()
      .filter(entry => entry.entry_type === 'PAYMENT')
      .reduce((total, entry) => total + Math.abs(Number(entry.signed_amount)), 0)
  );
  readonly brokerLedgerEntries = computed<Array<BrokerLedgerEntry & { brokerName: string }>>(() => {
    const selected = this.selectedBrokerIds();
    return this.allBrokerLedgers()
      .filter(({ broker }) => !selected.length || selected.includes(broker.id))
      .flatMap(({ broker, ledger }) => ledger.entries.map(entry => ({ ...entry, brokerName: broker.name })))
      .sort((left, right) => right.entry_date.localeCompare(left.entry_date));
  });
  readonly brokerPayableBalance = computed(() =>
    this.brokerLedgerEntries().reduce((total, entry) => total + Number(entry.signed_amount), 0));

  readonly brokerPanelEntries = computed<MasterDataEntry[]>(() =>
    this.brokers().map(broker => ({
      id: broker.id,
      name: broker.name,
      values: {
        mobile: broker.phone ?? '—',
        address: this.formatAddress(broker) || '—',
        brokerage_rate: `${broker.default_brokerage_rate ?? 2}%`,
      },
      status: broker.is_active ? 'Active' : 'Inactive',
      details: [broker.phone, this.formatAddress(broker)].filter((detail): detail is string => Boolean(detail)).join(' · '),
    })));
  readonly factoryPanelEntries = computed<MasterDataEntry[]>(() =>
    this.factories().map(factory => ({
      id: factory.id,
      name: factory.name,
      values: { address: this.formatAddress(factory) || '—' },
      status: factory.is_active ? 'Active' : 'Inactive',
      details: this.formatAddress(factory),
    })));
  readonly activeFactoryCount = computed(() => this.factories().filter(factory => factory.is_active).length);
  readonly legalEntityPanelEntries = computed<MasterDataEntry[]>(() =>
    this.legalEntities().map(entity => ({
      id: entity.id,
      name: entity.legal_name,
      values: {
        pan: entity.pan,
        gstin: entity.gstin ?? '—',
        entity_type: entity.entity_type,
      },
      status: entity.status === 'ACTIVE' ? 'Active' : 'Inactive',
      details: [entity.pan, entity.gstin, entity.entity_type, entity.status]
        .filter((detail): detail is string => Boolean(detail))
        .join(' · '),
    })));
  readonly itemPanelEntries = computed<MasterDataEntry[]>(() =>
    this.items().map(item => ({
      id: item.id,
      name: item.name,
      values: {
        default_rate: item.default_rate != null ? `₹${item.default_rate}` : '—',
      },
      status: item.is_active ? 'Active' : 'Inactive',
      details: item.default_rate != null ? String(item.default_rate) : '',
    })));
  readonly totalReceipts = computed(() => this.receipts().length);
  readonly totalPieces = computed(() =>
    this.receipts().reduce((total, receipt) => total + this.receiptPieces(receipt), 0));
  readonly pendingChallans = computed(() =>
    this.receipts().filter(receipt => !receipt.challan_number).length);
  readonly todayReceipts = computed(() => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return this.receipts().filter(receipt => receipt.receipt_date === today).length;
  });
  readonly navItems: { id: PageId; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'inward', label: 'Inward Parcel' },
    { id: 'inventory', label: 'Program & Inventory' },
    { id: 'outward', label: 'Outward' },
    { id: 'parties', label: 'Parties' },
    { id: 'items', label: 'Program Types' },
    { id: 'brokers', label: 'Brokers' },
    { id: 'entities', label: 'Legal Entities' },
    { id: 'factories', label: 'Factories' },
  ];
  readonly navSections = [
    {
      id: 'overview',
      label: 'Overview',
      items: this.navItems.filter(item => item.id === 'home'),
    },
    {
      id: 'operations',
      label: 'Operations',
      items: this.navItems.filter(item =>
        ['inward', 'inventory', 'outward'].includes(item.id)),
    },
    {
      id: 'business-setup',
      label: 'Business Setup',
      items: this.navItems.filter(item =>
        ['parties', 'items', 'brokers', 'entities', 'factories'].includes(item.id)),
    },
  ];

  constructor() {
    if (this.token()) this.loadData();
  }

  private readStoredUser(): User | null {
    try {
      return JSON.parse(localStorage.getItem('shree_setu_user') ?? 'null') as User | null;
    } catch {
      return null;
    }
  }

  login(): void {
    if (!this.organisation || !this.loginEmail || !this.loginPassword) {
      this.error.set('Enter your organisation, email, and password.');
      return;
    }
    this.loginBusy = true;
    this.error.set('');
    this.api.login(this.organisation.trim().toLowerCase(), this.loginEmail, this.loginPassword).subscribe({
      next: response => {
        localStorage.setItem('shree_setu_token', response.access_token);
        localStorage.setItem('shree_setu_user', JSON.stringify(response.user));
        localStorage.setItem('shree_setu_org', this.organisation.trim().toLowerCase());
        this.token.set(response.access_token);
        this.user.set(response.user);
        this.loginBusy = false;
        this.loadData();
      },
      error: error => {
        this.loginBusy = false;
        this.error.set(error?.error?.detail ?? 'Login failed.');
      },
    });
  }

  logout(): void {
    localStorage.removeItem('shree_setu_token');
    localStorage.removeItem('shree_setu_user');
    this.token.set(null);
    this.user.set(null);
  }

  loadData(): void {
    this.loading.set(true);
    forkJoin({
      parties: this.api.get<Party[]>('/parties?include_inactive=true'),
      brokers: this.api.get<Broker[]>('/brokers?include_inactive=true'),
      legalEntities: this.api.get<LegalEntity[]>('/legal-entities'),
      factories: this.api.get<Factory[]>('/factories?include_inactive=true'),
      items: this.api.get<Item[]>('/items?include_inactive=true'),
      receipts: this.api.get<Receipt[]>('/receipts'),
      outwardDocuments: this.api.get<OutwardDocument[]>('/outward'),
      availableStock: this.api.get<AvailableStock[]>('/outward/stock'),
      partyItemRates: this.api.get<PartyItemRate[]>('/party-item-rates'),
    }).subscribe({
      next: data => {
        this.parties.set(data.parties);
        this.brokers.set(data.brokers);
        this.buildPartyFields();
        this.legalEntities.set(data.legalEntities);
        this.factories.set(data.factories);
        this.items.set(data.items);
        this.receipts.set(data.receipts);
        this.outwardDocuments.set(data.outwardDocuments);
        this.availableStock.set(data.availableStock);
        this.partyItemRates.set(data.partyItemRates);
        const selectedPartyId = this.parties().some(party => party.is_active && party.id === this.selectedRatePartyId())
          ? this.selectedRatePartyId()
          : this.parties().find(party => party.is_active)?.id ?? '';
        this.selectedRatePartyId.set(selectedPartyId);
        this.loading.set(false);
      },
      error: error => {
        this.loading.set(false);
        if (error?.status === 401) this.logout();
        else this.error.set('Could not load inward data.');
      },
    });
  }

  openModal(): void {
    this.error.set('');
    this.success.set('');
    this.form = newInwardForm();
    this.modal.set(true);
  }

  closeModal(): void {
    if (!this.saving()) this.modal.set(false);
  }

  selectPage(page: PageId): void {
    this.activePage.set(page);
    if (page === 'parties') this.partyTab.set('overview');
    if (page === 'inventory') {
      this.selectedParcel.set(null);
      this.loadInventory();
    }
    this.search.set('');
    this.error.set('');
    this.success.set('');
  }

  loadInventory(force = false): void {
    if (this.inventoryLoading() || (!force && this.inventoryDashboard())) return;
    this.inventoryLoading.set(true);
    this.api.get<InventoryDashboard>('/inventory').subscribe({
      next: dashboard => {
        this.inventoryDashboard.set(dashboard);
        this.inventoryLoading.set(false);
        this.inventoryPage.set(1);
      },
      error: error => {
        this.inventoryLoading.set(false);
        this.error.set(error?.error?.detail ?? 'Could not load Program & Inventory.');
      },
    });
  }

  openParcelDetail(inwardReceiptId: string): void {
    this.inventoryDetailLoading.set(true);
    this.error.set('');
    this.api.get<ParcelDetail>(`/inventory/${inwardReceiptId}`).subscribe({
      next: detail => {
        this.selectedParcel.set(detail);
        this.inventoryDetailLoading.set(false);
      },
      error: error => {
        this.inventoryDetailLoading.set(false);
        this.error.set(error?.error?.detail ?? 'Could not load parcel details.');
      },
    });
  }

  closeParcelDetail(): void {
    this.selectedParcel.set(null);
    this.error.set('');
  }

  updateInventorySearch(value: string): void {
    this.inventorySearch.set(value);
    this.inventoryPage.set(1);
  }

  updateInventoryFilterQuery(key: InventoryFilterKey, value: string): void {
    this.inventoryFilterQueries.update(queries => ({ ...queries, [key]: value }));
  }

  inventoryFilterQuery(key: InventoryFilterKey): string {
    return this.inventoryFilterQueries()[key];
  }

  isInventoryFilterSelected(key: InventoryFilterKey, value: string): boolean {
    return this.inventoryFilters()[key].includes(value);
  }

  inventoryFilterOptions(key: InventoryFilterKey): string[] {
    const query = this.inventoryFilterQueries()[key].trim().toLowerCase();
    return [...new Set(
      (this.inventoryDashboard()?.parcels ?? [])
        .map(row => this.inventoryFilterValue(row, key)),
    )]
      .filter(value => !query || value.toLowerCase().includes(query))
      .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
  }

  inventoryFilterValue(row: ParcelRegister, key: InventoryFilterKey): string {
    switch (key) {
      case 'challan': return row.challan_number || 'Pending';
      case 'party': return row.party;
      case 'quantity': return String(row.quantity);
      case 'program': return row.program_status;
      case 'invoice': return row.invoice_status;
      case 'dc': return row.dc_status;
    }
  }

  toggleInventoryFilter(key: InventoryFilterKey, value: string): void {
    const current = this.inventoryFilters()[key];
    const next = current.includes(value)
      ? current.filter(candidate => candidate !== value)
      : [...current, value];
    this.inventoryFilters.update(filters => ({ ...filters, [key]: next }));
    this.inventoryPage.set(1);
  }

  clearInventoryFilter(key: InventoryFilterKey): void {
    this.inventoryFilters.update(filters => ({ ...filters, [key]: [] }));
    this.inventoryFilterQueries.update(queries => ({ ...queries, [key]: '' }));
    this.inventoryPage.set(1);
  }

  clearInventoryFilters(): void {
    this.inventoryFilters.set(emptyInventoryFilters());
    this.inventoryFilterQueries.set(emptyInventoryFilterQueries());
    this.inventorySearch.set('');
    this.inventoryPage.set(1);
  }

  sortInventory(key: InventorySortKey): void {
    if (this.inventorySortKey() === key) {
      this.inventorySortDirection.update(direction => direction === 'asc' ? 'desc' : 'asc');
    } else {
      this.inventorySortKey.set(key);
      this.inventorySortDirection.set('asc');
    }
    this.inventoryPage.set(1);
  }

  setInventoryPage(page: number): void {
    this.inventoryPage.set(Math.min(Math.max(1, page), this.inventoryPageCount()));
  }

  exportInventory(): void {
    const headers = ['Challan Number', 'Party', 'Quantity', 'Program', 'Invoice', 'DC'];
    const rows = this.inventoryFilteredRows().map(row => [
      row.challan_number ?? 'Pending',
      row.party,
      String(row.quantity),
      row.program_status,
      row.invoice_status,
      row.dc_status,
    ]);
    const csv = [headers, ...rows]
      .map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(','))
      .join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `program-inventory-${localToday()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private newOutwardLine(): OutwardFormLine {
    return { item_id: '', receipt_line_id: '', quantity: 1, unit_rate: 0, tax_rate: 0 };
  }

  activeLegalEntities(): LegalEntity[] {
    return this.legalEntities().filter(entity => entity.status === 'ACTIVE');
  }

  selectRateParty(partyId: string): void {
    this.selectedRatePartyId.set(partyId);
    this.selectRateItem('');
  }

  itemsForRate(): Item[] {
    return this.items()
      .filter(item => item.is_active)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  selectableItems(): Item[] {
    return this.items().filter(item => item.is_active);
  }

  selectableSareeItems(): Item[] {
    return this.selectableItems();
  }

  editableReceiptSareeItems(): Item[] {
    const receipt = this.editingReceipt();
    const existingIds = new Set(receipt?.lines.flatMap(line =>
      [line.item_id, ...line.item_details.map(detail => detail.item_id)]) ?? []);
    return this.items().filter(item => item.is_active || existingIds.has(item.id));
  }

  receiptItemTotal(lines: ReceiptItemFormLine[]): number {
    return lines.reduce((total, line) => {
      const quantity = Number(line.quantity);
      return Number.isInteger(quantity) && quantity > 0 ? total + quantity : total;
    }, 0);
  }

  addProgramRow(form: InwardForm): void {
    form.item_details = [...form.item_details, { item_id: '', quantity: null }];
  }

  removeProgramRow(form: InwardForm, index: number): void {
    form.item_details = form.item_details.filter((_line, lineIndex) => lineIndex !== index);
  }

  toggleProgramAllocation(form: InwardForm, toggle: HTMLInputElement): void {
    if (toggle.checked) {
      form.program_allocation = true;
      if (!form.item_details.length) this.addProgramRow(form);
      return;
    }
    if (form.item_details.some(row => !isBlankProgramRow(row))
      && !window.confirm('Discard the program allocation entries? The inward details are kept.')) {
      toggle.checked = true;
      return;
    }
    form.program_allocation = false;
    form.item_details = [];
  }

  unallocatedQuantity(form: InwardForm): number {
    return Number(form.total_item_quantity || 0) - this.receiptItemTotal(form.item_details);
  }

  private programRows(form: InwardForm): ReceiptItemFormLine[] {
    return form.program_allocation ? form.item_details.filter(row => !isBlankProgramRow(row)) : [];
  }

  private inwardError(form: InwardForm): string {
    const missing = [
      !form.factory_id && 'Factory',
      !form.lr_number.trim() && 'LR Number',
      !form.bale_number.trim() && 'Bale Number',
      !isPositiveInteger(form.quantity_received) && 'Bale Count',
      !isPositiveInteger(form.total_item_quantity) && 'Received Quantity',
      !form.receipt_date && 'Receipt Date',
    ].filter(Boolean);
    if (missing.length) return `Complete the required fields: ${missing.join(', ')}.`;
    if (form.challan_date && !form.challan_number.trim()) {
      return 'Enter a party challan number when providing a challan date.';
    }
    const rows = this.programRows(form);
    if (rows.some(row => !row.item_id || !isPositiveInteger(row.quantity))) {
      return 'Each program row needs a program type and a whole-number quantity of at least 1.';
    }
    const programmed = this.receiptItemTotal(rows);
    if (programmed > Number(form.total_item_quantity)) {
      return `Programmed quantity (${programmed}) cannot exceed received quantity (${form.total_item_quantity}).`;
    }
    return '';
  }

  private inwardPayload(form: InwardForm) {
    return {
      party_id: form.party_id || null,
      factory_id: form.factory_id,
      receipt_date: form.receipt_date,
      lr_number: form.lr_number.trim(),
      lr_date: form.lr_date || null,
      saree_description: form.saree_description.trim() || null,
      challan_number: form.challan_number.trim() || null,
      challan_date: form.challan_date || null,
      total_item_quantity: Number(form.total_item_quantity),
      notes: form.notes.trim() || null,
      lines: [{
        item_id: form.item_id,
        bale_number: form.bale_number.trim(),
        quantity_received: Number(form.quantity_received),
        item_details: this.programRows(form).map(row => ({
          item_id: row.item_id,
          quantity: Number(row.quantity),
        })),
      }],
    };
  }

  defaultRate(itemId: string): number | null {
    return this.items().find(item => item.id === itemId)?.default_rate ?? null;
  }

  itemDisplayName(item: Item): string {
    if (!item.parent_item_id) return item.name;
    const parentName = this.items().find(candidate => candidate.id === item.parent_item_id)?.name;
    return parentName ? `${parentName} · ${item.name}` : item.name;
  }

  selectRateItem(itemId: string): void {
    this.selectedRateItemId.set(itemId);
    const savedRate = this.partyItemRates().find(rate =>
      rate.party_id === this.selectedRatePartyId() && rate.item_id === itemId);
    this.partyItemRateForm = {
      agreed_rate: savedRate ? String(savedRate.agreed_rate) : '',
      effective_from: savedRate?.effective_from ?? new Date().toISOString().slice(0, 10),
      is_active: savedRate?.is_active ?? true,
    };
  }

  ratesForSelectedParty(): PartyItemRate[] {
    return this.partyItemRates()
      .filter(rate => {
        return rate.party_id === this.selectedRatePartyId();
      })
      .sort((a, b) => {
        const aName = this.items().find(item => item.id === a.item_id)?.name ?? '';
        const bName = this.items().find(item => item.id === b.item_id)?.name ?? '';
        return aName.localeCompare(bName);
      });
  }

  savePartyItemRate(): void {
    const partyId = this.selectedRatePartyId();
    const itemId = this.selectedRateItemId();
    const agreedRate = Number(this.partyItemRateForm.agreed_rate);
    if (!partyId || !itemId || !this.partyItemRateForm.effective_from ||
      !Number.isFinite(agreedRate) || agreedRate < 0) {
      this.error.set('Select a party and program type, then enter a valid rate and effective date.');
      return;
    }

    this.error.set('');
    this.success.set('');
    this.rateSaving.set(true);
    this.api.put<PartyItemRate>(
      `/parties/${partyId}/item-rates/${itemId}`,
      {
        agreed_rate: agreedRate,
        effective_from: this.partyItemRateForm.effective_from,
        is_active: this.partyItemRateForm.is_active,
      },
    ).subscribe({
      next: rate => {
        this.partyItemRates.update(rates => [
          ...rates.filter(existing =>
            existing.party_id !== rate.party_id || existing.item_id !== rate.item_id),
          rate,
        ]);
        this.selectRateItem(itemId);
        this.rateSaving.set(false);
        this.success.set(`Rate saved for ${this.itemName(itemId)}.`);
      },
      error: error => {
        this.rateSaving.set(false);
        this.error.set(error?.error?.detail ?? 'Could not save party item rate.');
      },
    });
  }

  saveItem(): void {
    if (this.itemSaving()) return;
    const rawRate = String(this.itemForm.default_rate ?? '').trim();
    const defaultRate = rawRate ? Number(rawRate) : null;
    const payload = {
      name: this.itemForm.name.trim(),
      default_rate: defaultRate,
    };
    if (!payload.name) {
      this.error.set('Enter a program type name.');
      return;
    }
    if (payload.default_rate !== null && (!Number.isFinite(payload.default_rate) || payload.default_rate < 0)) {
      this.error.set('Enter a valid default rate of zero or more.');
      return;
    }

    const itemId = this.editingItemId();
    this.itemSaving.set(true);
    this.error.set('');
    this.success.set('');
    const saveRequest = itemId
      ? this.api.patch<Item>(`/items/${itemId}`, payload)
      : this.api.post<Item>('/items', payload);
    saveRequest.subscribe({
      next: item => {
        this.items.update(items => {
          const updated = itemId
            ? items.map(existing => existing.id === item.id ? item : existing)
            : [...items, item];
          return updated.sort((a, b) => a.name.localeCompare(b.name));
        });
        this.resetItemForm();
        this.itemSaving.set(false);
        this.success.set(`Program type ${itemId ? 'updated' : 'added'}: ${item.name}`);
      },
      error: error => {
        this.itemSaving.set(false);
        this.error.set(error?.error?.detail ?? `Could not ${itemId ? 'update' : 'add'} program type.`);
      },
    });
  }

  editItem(itemId: string): void {
    if (this.user()?.role !== 'admin' || this.itemSaving()) return;
    const item = this.items().find(candidate => candidate.id === itemId);
    if (!item) return;
    this.itemForm = {
      name: item.name,
      default_rate: item.default_rate ?? '',
    };
    this.editingItemId.set(item.id);
    this.error.set('');
    this.success.set('');
  }

  cancelItemEdit(): void {
    if (!this.itemSaving()) this.resetItemForm();
  }

  private resetItemForm(): void {
    this.itemForm = {
      name: '',
      default_rate: '',
    };
    this.editingItemId.set(null);
  }

  onOutwardPartyChange(partyId: string): void {
    void partyId;
    this.outwardForm.add_brokerage = false;
    this.outwardForm.broker_id = '';
    this.outwardForm.brokerage_payer = '';
    this.outwardForm.brokerage_rate = 0;
    this.outwardLines = this.outwardLines.map(line => ({
      receipt_line_id: '',
      item_id: '',
      quantity: 1,
      unit_rate: 0,
      tax_rate: 0,
    }));
  }

  onOutwardBrokerageToggle(): void {
    if (this.outwardForm.add_brokerage) {
      if (!this.outwardForm.broker_id) {
        this.outwardForm.broker_id = '';
      }
      if (!this.outwardForm.brokerage_payer) this.outwardForm.brokerage_payer = 'PARTY';
      if (Number(this.outwardForm.brokerage_rate) === 0) this.outwardForm.brokerage_rate = 2;
    } else {
      this.outwardForm.broker_id = '';
      this.outwardForm.brokerage_payer = '';
      this.outwardForm.brokerage_rate = 0;
    }
  }

  onOutwardBrokerChange(): void {
    if (!this.outwardForm.broker_id) {
      this.outwardForm.add_brokerage = false;
      this.outwardForm.brokerage_payer = '';
      this.outwardForm.brokerage_rate = 0;
      return;
    }
    this.outwardForm.add_brokerage = true;
    const broker = this.brokers().find(candidate => candidate.id === this.outwardForm.broker_id);
    this.outwardForm.brokerage_payer ||= 'PARTY';
    if (Number(this.outwardForm.brokerage_rate) === 0) {
      this.outwardForm.brokerage_rate = broker?.default_brokerage_rate ?? 2;
    }
  }

  onOutwardBrokeragePayerChange(): void {
    if (!this.outwardForm.brokerage_payer) {
      this.outwardForm.add_brokerage = false;
      this.outwardForm.broker_id = '';
      this.outwardForm.brokerage_rate = 0;
    }
  }

  onOutwardDateChange(): void {
    this.outwardLines = this.outwardLines.map(line =>
      this.withDefaultPartyRate(line, this.outwardForm.party_id));
  }

  onOutwardItemChange(line: OutwardFormLine): void {
    if (line.item_id === this.rejectReturnItemId) {
      this.outwardLines = this.outwardLines.map(candidate =>
        candidate === line
          ? {
              ...candidate,
              unit_rate: 0,
              tax_rate: 0,
              quantity: Math.min(
                1,
                this.outwardLineAvailableQuantity(candidate, this.rejectReturnItemId),
              ),
            }
          : candidate);
      return;
    }
    this.outwardLines = this.outwardLines.map(candidate =>
      candidate === line
        ? {
            ...this.withDefaultPartyRate(candidate, this.outwardForm.party_id),
            quantity: this.outwardLineAvailableQuantity(candidate, candidate.item_id),
          }
        : candidate);
  }

  onOutwardReceiptLineChange(line: OutwardFormLine): void {
    const stock = this.availableStock().find(
      candidate => candidate.receipt_line_id === line.receipt_line_id,
    );
    if (!stock) return;

    const choices = this.itemsForOutwardLine(line);
    const itemId = stock.item_details.length && choices.length === 1 ? choices[0].id : '';
    const updated = {
      ...line,
      item_id: itemId,
      quantity: itemId ? this.outwardLineAvailableQuantity(line, itemId) : 1,
      unit_rate: 0,
    };
    this.outwardLines = this.outwardLines.map(candidate =>
      candidate === line
        ? this.withDefaultPartyRate(updated, this.outwardForm.party_id)
        : candidate);
  }

  itemsForOutwardLine(line: OutwardFormLine): Item[] {
    const stock = this.availableStock().find(
      candidate => candidate.receipt_line_id === line.receipt_line_id,
    );
    if (!stock?.item_details.length) return this.selectableSareeItems();
    return stock.item_details
      .filter(detail => this.outwardLineAvailableQuantity(line, detail.item_id) > 0)
      .map(detail => this.items().find(item => item.id === detail.item_id))
      .filter((item): item is Item => item !== undefined && item.is_active);
  }

  outwardLineAvailableQuantity(line: OutwardFormLine, itemId = line.item_id): number {
    const stock = this.availableStock().find(
      candidate => candidate.receipt_line_id === line.receipt_line_id,
    );
    if (!stock) return 0;
    const otherLines = this.outwardLines.filter(
      candidate => candidate !== line && candidate.receipt_line_id === stock.receipt_line_id,
    );
    if (itemId === this.rejectReturnItemId) {
      return Math.max(0, stock.paired_available_quantity -
        otherLines.reduce((total, candidate) => total + Number(candidate.quantity || 0), 0));
    }
    const baleAvailable = stock.paired_available_quantity
      - otherLines.reduce((total, candidate) => total + Number(candidate.quantity || 0), 0);
    const itemDetail = stock.item_details.find(detail => detail.item_id === itemId);
    if (stock.item_details.length && !itemDetail) return 0;
    const itemAvailable = itemDetail
      ? itemDetail.paired_available_quantity
        - otherLines
          .filter(candidate => candidate.item_id === itemId)
          .reduce((total, candidate) => total + Number(candidate.quantity || 0), 0)
      : stock.paired_available_quantity;
    return Math.max(0, Math.min(baleAvailable, itemAvailable));
  }

  private withDefaultPartyRate(line: OutwardFormLine, partyId: string): OutwardFormLine {
    if (line.item_id === this.rejectReturnItemId) {
      return { ...line, unit_rate: 0, tax_rate: 0 };
    }
    const rate = this.partyItemRates().find(candidate =>
      candidate.party_id === partyId &&
      candidate.item_id === line.item_id &&
      candidate.is_active &&
      candidate.effective_from <= this.outwardForm.document_date);
    return { ...line, unit_rate: rate?.agreed_rate ?? Number(this.defaultRate(line.item_id) ?? 0) };
  }

  private syncPartyRatesFromInvoice(document: OutwardDocument): void {
    if (document.document_type !== 'SUPPLIER_INVOICE') return;
    this.partyItemRates.update(rates => {
      const updated = [...rates];
      for (const line of document.lines) {
        if (!line.item_id) continue;
        const existingIndex = updated.findIndex(rate =>
          rate.party_id === document.party_id && rate.item_id === line.item_id);
        const existing = updated[existingIndex];
        const defaultRate = this.defaultRate(line.item_id);
        if (defaultRate !== null && Number(line.unit_rate) === Number(defaultRate)
          && (!existing?.is_active || existing.effective_from > document.document_date)) continue;
        const rate: PartyItemRate = {
          ...(existingIndex >= 0 ? updated[existingIndex] : {}),
          party_id: document.party_id,
          item_id: line.item_id,
          agreed_rate: line.unit_rate,
          effective_from: document.document_date,
          is_active: true,
        };
        if (existingIndex >= 0) updated[existingIndex] = rate;
        else updated.push(rate);
      }
      return updated;
    });
  }

  saveLegalEntity(): void {
    if (this.legalEntityForm.pincode.trim() && !/^\d{6}$/.test(this.legalEntityForm.pincode.trim())) {
      this.error.set('Enter a valid 6-digit PIN code.');
      return;
    }
    const legalName = this.legalEntityForm.legal_name.trim();
    const pan = this.legalEntityForm.pan.trim().toUpperCase();
    const gstin = this.legalEntityForm.gstin.trim().toUpperCase();
    const bankIfsc = this.legalEntityForm.bank_ifsc.trim().toUpperCase();
    const entityType = this.legalEntityForm.entity_type.trim();
    if (this.legalEntitySaving()) return;
    if (!legalName || !entityType || !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
      this.error.set('Enter a legal name, a valid 10-character PAN, and an entity type.');
      return;
    }
    if (
      gstin &&
      (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin) ||
        gstin.slice(2, 12) !== pan)
    ) {
      this.error.set('Enter a valid GSTIN that matches the legal entity PAN.');
      return;
    }
    if (bankIfsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc)) {
      this.error.set('Enter a valid 11-character IFSC code (e.g., SBIN0001234).');
      return;
    }

    const entityId = this.editingLegalEntityId();
    const payload = {
      legal_name: legalName,
      address_line: this.legalEntityForm.address_line.trim() || null,
      city: this.legalEntityForm.city.trim() || null,
      state: this.legalEntityForm.state.trim() || null,
      pincode: this.legalEntityForm.pincode.trim() || null,
      mobile_number: this.legalEntityForm.mobile_number.trim() || null,
      email: this.legalEntityForm.email.trim() || null,
      bank_account_holder: this.legalEntityForm.bank_account_holder.trim() || null,
      bank_name: this.legalEntityForm.bank_name.trim() || null,
      bank_branch: this.legalEntityForm.bank_branch.trim() || null,
      bank_account_number: this.legalEntityForm.bank_account_number.trim() || null,
      bank_ifsc: bankIfsc || null,
      pan,
      gstin: gstin || null,
      entity_type: entityType,
      status: this.legalEntityForm.status,
    };
    this.legalEntitySaving.set(true);
    this.error.set('');
    this.success.set('');
    const saveRequest = entityId
      ? this.api.patch<LegalEntity>(`/legal-entities/${entityId}`, payload)
      : this.api.post<LegalEntity>('/legal-entities', payload);
    saveRequest.subscribe({
      next: entity => {
        this.legalEntities.update(entities => {
          const updated = entityId
            ? entities.map(existing => existing.id === entity.id ? entity : existing)
            : [...entities, entity];
          return updated.sort((a, b) => a.legal_name.localeCompare(b.legal_name));
        });
        this.resetLegalEntityForm();
        this.legalEntitySaving.set(false);
        this.success.set(`Legal entity ${entityId ? 'updated' : 'added'}: ${entity.legal_name}`);
      },
      error: error => {
        this.legalEntitySaving.set(false);
        this.error.set(error?.error?.detail ?? `Could not ${entityId ? 'update' : 'add'} legal entity`);
      },
    });
  }

  editLegalEntity(entityId: string): void {
    if (this.user()?.role !== 'admin' || this.legalEntitySaving()) return;
    const entity = this.legalEntities().find(candidate => candidate.id === entityId);
    if (!entity) return;
    this.legalEntityForm = {
      legal_name: entity.legal_name,
      address_line: entity.address_line ?? '',
      city: entity.city ?? '',
      state: entity.state ?? '',
      pincode: entity.pincode ?? '',
      mobile_number: entity.mobile_number ?? '',
      email: entity.email ?? '',
      bank_account_holder: entity.bank_account_holder ?? '',
      bank_name: entity.bank_name ?? '',
      bank_branch: entity.bank_branch ?? '',
      bank_account_number: entity.bank_account_number ?? '',
      bank_ifsc: entity.bank_ifsc ?? '',
      pan: entity.pan,
      gstin: entity.gstin ?? '',
      entity_type: entity.entity_type,
      status: entity.status,
    };
    this.editingLegalEntityId.set(entity.id);
    this.error.set('');
    this.success.set('');
  }

  cancelLegalEntityEdit(): void {
    if (!this.legalEntitySaving()) this.resetLegalEntityForm();
  }

  private resetLegalEntityForm(): void {
    this.legalEntityForm = {
      legal_name: '',
      address_line: '',
      city: '',
      state: '',
      pincode: '',
      mobile_number: ''
      email: '',
      bank_account_holder: '',
      bank_name: '',
      bank_branch: '',
      bank_account_number: '',
      bank_ifsc: '',
      pan: '',
      gstin: '',
      entity_type: 'PRIVATE_LIMITED_COMPANY',
      status: 'ACTIVE',
    };
    this.editingLegalEntityId.set(null);
  }

  openOutwardForm(): void {
    this.outwardForm = {
      entity_id: this.activeLegalEntities().length === 1 ? this.activeLegalEntities()[0].id : '',
      party_id: '',
      document_date: new Date().toISOString().slice(0, 10),
      tax_type: 'CGST_SGST',
      add_brokerage: false,
      broker_id: '',
      brokerage_payer: '',
      brokerage_rate: '',
      notes: '',
    };
    this.outwardLines = [this.newOutwardLine()];
    this.printDocuments.set([]);
    this.outwardFormOpen.set(true);
    this.error.set('');
    this.success.set('');
  }

  cancelOutwardForm(): void {
    if (!this.outwardSaving()) this.outwardFormOpen.set(false);
  }

  addOutwardLine(): void {
    this.outwardLines = [...this.outwardLines, this.newOutwardLine()];
  }

  removeOutwardLine(index: number): void {
    if (this.outwardLines.length > 1) {
      this.outwardLines = this.outwardLines.filter((_line, lineIndex) => lineIndex !== index);
    }
  }

  stockLabel(stock: AvailableStock): string {
    const challan = stock.challan_number ? `Challan ${stock.challan_number}` : 'No inward challan';
    return `${challan} · Bale ${stock.bale_number} · LR ${stock.lr_number} · ${stock.paired_available_quantity} pcs · ${stock.receipt_number}`;
  }

  availableStockForParty(): AvailableStock[] {
    const partyId = this.outwardForm.party_id;
    if (!partyId) return [];
    return this.availableStock().filter(stock =>
      stock.party_id === partyId &&
      stock.available_quantity > 0 &&
      (stock.invoice_available_quantity > 0 || stock.item_details.length === 0 ||
        stock.item_details.some(detail => detail.paired_available_quantity > 0)));
  }

  saveOutwardDocuments(): void {
    if (this.outwardSaving()) return;
    if (!this.outwardForm.entity_id || !this.outwardForm.party_id || !this.outwardForm.document_date) {
      this.error.set('Select a legal entity and party, and enter the document date.');
      return;
    }

    const deliveryQuantityByStock = new Map<string, number>();
    const invoiceQuantityByStock = new Map<string, number>();
    const quantityByItem = new Map<string, number>();
    for (const line of this.outwardLines) {
      const stockId = line.receipt_line_id;
      deliveryQuantityByStock.set(
        stockId,
        (deliveryQuantityByStock.get(stockId) ?? 0) + Number(line.quantity),
      );
      invoiceQuantityByStock.set(
        stockId,
        (invoiceQuantityByStock.get(stockId) ?? 0) + Number(line.quantity),
      );
      if (line.item_id !== this.rejectReturnItemId) {
        const itemKey = `${stockId}:${line.item_id}`;
        quantityByItem.set(itemKey, (quantityByItem.get(itemKey) ?? 0) + Number(line.quantity));
      }
    }
    const invalidLine = this.outwardLines.some(line => {
      const stock = this.availableStock().find(
        entry => entry.receipt_line_id === line.receipt_line_id,
      );
      if (
        !line.item_id ||
        (!stock?.item_details.length && line.item_id !== this.rejectReturnItemId &&
          !this.selectableSareeItems().some(item => item.id === line.item_id)) ||
        !stock ||
        stock.party_id !== this.outwardForm.party_id ||
        !Number.isInteger(Number(line.quantity)) ||
        Number(line.quantity) < 1 ||
        (deliveryQuantityByStock.get(stock.receipt_line_id) ?? 0) > stock.available_quantity ||
        (invoiceQuantityByStock.get(stock.receipt_line_id) ?? 0) > stock.invoice_available_quantity
      ) return true;
      if (line.item_id === this.rejectReturnItemId) {
        return Number(line.unit_rate) !== 0 || Number(line.tax_rate) !== 0;
      }
      if (
        !Number.isFinite(Number(line.unit_rate)) ||
        Number(line.unit_rate) < 0 ||
        !Number.isFinite(Number(line.tax_rate)) ||
        Number(line.tax_rate) < 0 ||
        Number(line.tax_rate) > 100
      ) return true;
      const itemDetail = stock.item_details.find(detail => detail.item_id === line.item_id);
      if (stock.item_details.length && !itemDetail) return true;
      return itemDetail !== undefined &&
        (quantityByItem.get(`${stock.receipt_line_id}:${line.item_id}`) ?? 0) >
          itemDetail.paired_available_quantity;
    });
    if (invalidLine) {
      this.error.set('Choose an available party bale and linked item for each line, and enter valid quantities, rates, and tax.');
      return;
    }

    this.outwardSaving.set(true);
    this.error.set('');
    this.success.set('');
    this.api.post<PairedOutwardResponse>('/outward/paired', {
      entity_id: this.outwardForm.entity_id,
      party_id: this.outwardForm.party_id,
      document_date: this.outwardForm.document_date,
      tax_type: this.outwardForm.tax_type,
      add_brokerage: this.outwardForm.add_brokerage,
      broker_id: this.outwardForm.add_brokerage ? (this.outwardForm.broker_id || null) : null,
      brokerage_payer: this.outwardForm.add_brokerage ? (this.outwardForm.brokerage_payer || null) : null,
      brokerage_rate: this.outwardForm.add_brokerage && this.outwardForm.brokerage_rate !== ''
        ? Number(this.outwardForm.brokerage_rate)
        : 0,
      notes: this.outwardForm.notes.trim() || null,
      lines: this.outwardLines.map(line => ({
        item_id: line.item_id === this.rejectReturnItemId ? null : line.item_id,
        receipt_line_id: line.receipt_line_id,
        quantity: Number(line.quantity),
        unit_rate: line.item_id === this.rejectReturnItemId ? 0 : Number(line.unit_rate),
        tax_rate: line.item_id === this.rejectReturnItemId ? 0 : Number(line.tax_rate),
        is_reject_return: line.item_id === this.rejectReturnItemId,
      })),
    }).subscribe({
      next: documents => {
        const { invoice, delivery_challan: challan } = documents;
        this.outwardDocuments.update(existing => [invoice, challan, ...existing]);
        this.syncPartyRatesFromInvoice(invoice);
        const invoiceQuantities = this.outwardUsageByStockAndItem(invoice);
        const challanQuantities = this.outwardUsageByStockAndItem(challan);
        this.availableStock.update(stock => stock
          .map(entry => {
            const invoiced = invoiceQuantities.get(entry.receipt_line_id);
            const delivered = challanQuantities.get(entry.receipt_line_id);
            const availableQuantity = Math.max(0, entry.available_quantity - (delivered?.total ?? 0));
            const invoiceAvailableQuantity = Math.max(
              0,
              entry.invoice_available_quantity - (invoiced?.total ?? 0),
            );
            return {
              ...entry,
              available_quantity: availableQuantity,
              invoice_available_quantity: invoiceAvailableQuantity,
              paired_available_quantity: Math.min(availableQuantity, invoiceAvailableQuantity),
              item_details: entry.item_details.map(detail => {
                const key = detail.item_id;
                const itemDelivered = delivered?.items.get(key) ?? 0;
                const itemInvoiced = invoiced?.items.get(key) ?? 0;
                const deliveryAvailable = Math.max(
                  0,
                  detail.delivery_available_quantity - itemDelivered,
                );
                const itemInvoiceAvailable = Math.max(
                  0,
                  detail.invoice_available_quantity - itemInvoiced,
                );
                return {
                  ...detail,
                  delivery_available_quantity: deliveryAvailable,
                  invoice_available_quantity: itemInvoiceAvailable,
                  paired_available_quantity: Math.min(
                    deliveryAvailable,
                    itemInvoiceAvailable,
                    availableQuantity,
                    invoiceAvailableQuantity,
                  ),
                };
              }),
            };
          })
          .filter(entry => entry.available_quantity > 0 || entry.invoice_available_quantity > 0));
        this.outwardSaving.set(false);
        this.outwardFormOpen.set(false);
        this.printDocuments.set([invoice, challan]);
        this.success.set(`Invoice ${invoice.document_number} and delivery challan ${challan.document_number} created.`);
      },
      error: error => {
        this.outwardSaving.set(false);
        this.error.set(error?.error?.detail ?? 'Could not create invoice and delivery challan');
      },
    });
  }

  private outwardUsageByStockAndItem(
    document: OutwardDocument,
  ): Map<string, { total: number; items: Map<string, number> }> {
    const usage = new Map<string, { total: number; items: Map<string, number> }>();
    for (const line of document.lines) {
      if (!line.receipt_line_id) continue;
      const stockUsage = usage.get(line.receipt_line_id) ?? { total: 0, items: new Map<string, number>() };
      stockUsage.total += line.quantity;
      if (line.item_id) {
        stockUsage.items.set(line.item_id, (stockUsage.items.get(line.item_id) ?? 0) + line.quantity);
      }
      usage.set(line.receipt_line_id, stockUsage);
    }
    return usage;
  }

  documentTypeName(type: OutwardDocumentType): string {
    return type === 'SUPPLIER_INVOICE' ? 'Supplier invoice' : 'Delivery challan';
  }

  toggleDeletedOutward(): void {
    if (this.showDeletedOutward()) {
      this.showDeletedOutward.set(false);
      return;
    }
    this.outwardChanging.set(true);
    this.error.set('');
    this.api.get<OutwardDocument[]>('/outward/deleted').subscribe({
      next: documents => {
        this.deletedOutwardDocuments.set(documents);
        this.showDeletedOutward.set(true);
        this.outwardChanging.set(false);
      },
      error: error => {
        this.outwardChanging.set(false);
        this.error.set(error?.error?.detail ?? 'Could not load recently deleted documents');
      },
    });
  }

  deleteOutwardDocument(document: OutwardDocument): void {
    if (this.outwardChanging()) return;
    if (!window.confirm(`Delete ${document.document_number} and its linked document? Both can be recovered later.`)) return;
    this.outwardChanging.set(true);
    this.error.set('');
    this.success.set('');
    this.api.delete<OutwardDocument[]>(`/outward/${document.id}`).subscribe({
      next: documents => {
        const ids = new Set(documents.map(entry => entry.id));
        this.outwardDocuments.update(existing => existing.filter(entry => !ids.has(entry.id)));
        this.deletedOutwardDocuments.update(existing => [...documents, ...existing.filter(entry => !ids.has(entry.id))]);
        this.printDocuments.update(existing => existing.filter(entry => !ids.has(entry.id)));
        this.success.set('Document and any linked document moved to Recently deleted.');
        this.refreshOutwardStock();
      },
      error: error => {
        this.outwardChanging.set(false);
        this.error.set(error?.error?.detail ?? 'Could not delete outward documents');
      },
    });
  }

  restoreOutwardDocument(document: OutwardDocument): void {
    if (this.outwardChanging()) return;
    this.outwardChanging.set(true);
    this.error.set('');
    this.success.set('');
    this.api.post<OutwardDocument[]>(`/outward/${document.id}/restore`, {}).subscribe({
      next: documents => {
        const ids = new Set(documents.map(entry => entry.id));
        this.deletedOutwardDocuments.update(existing => existing.filter(entry => !ids.has(entry.id)));
        this.outwardDocuments.update(existing => [...documents, ...existing.filter(entry => !ids.has(entry.id))]);
        this.success.set('Document and any linked document restored.');
        this.refreshOutwardStock();
      },
      error: error => {
        this.outwardChanging.set(false);
        this.error.set(error?.error?.detail ?? 'Could not restore outward documents');
      },
    });
  }

  private refreshOutwardStock(): void {
    this.api.get<AvailableStock[]>('/outward/stock').subscribe({
      next: stock => {
        this.availableStock.set(stock);
        this.outwardChanging.set(false);
      },
      error: error => {
        this.outwardChanging.set(false);
        this.error.set(error?.error?.detail ?? 'Documents were updated, but stock could not be refreshed. Reload the page.');
      },
    });
  }

  outwardQuantityTotal(document: OutwardDocument): number {
    return document.lines.reduce((total, line) => total + line.quantity, 0);
  }

  invoiceBlankRows(document: OutwardDocument): number[] {
    return Array.from({ length: Math.max(0, 6 - document.lines.length) }, (_, index) => index);
  }

  printOutwardDocument(document: OutwardDocument): void {
    this.printDocuments.set([document]);
  }

  printOutwardDocuments(): void {
    const printPages = Array.from(document.querySelectorAll('.print-document .outward-print-page'))
      .map(page => page.outerHTML)
      .join('');
    if (!printPages) return;

    const printStyles = Array.from(document.styleSheets)
      .flatMap(styleSheet => {
        try {
          return Array.from(styleSheet.cssRules).map(rule => rule.cssText);
        } catch {
          return [];
        }
      })
      .join('\n');

    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) {
      this.error.set('Allow popups to print or save the invoice as PDF.');
      return;
    }

    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Invoice and Delivery Challan</title>
          <style>
            @page { size: A4 portrait; margin: 0; }
            * { box-sizing: border-box; }
            html, body { width: 210mm; min-height: 297mm; margin: 0; padding: 0; background: #fff; }
            ${printStyles}
            .outward-print-page { width: 210mm !important; min-height: 297mm !important; margin: 0 !important; padding: 10mm 11mm 9mm !important; box-shadow: none !important; }
            .outward-print-page:not(:last-child) { break-after: page; }
          </style>
        </head>
        <body>${printPages}</body>
      </html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 300);
  }

  closePrintDocument(): void {
    this.printDocuments.set([]);
  }

  private buildPartyFields(): void {
    this.{ key: 'pincode', label: 'PIN code', type: 'text', maxLength: 6, pattern: '[0-9]{6}', placeholder: '6-digit PIN code' },
partyFields = [
      { key: 'name', label: 'Business name *', type: 'text', required: true, maxLength: 200, placeholder: 'Party name' },
      {
        key: 'phone',
        label: 'Contact number',
        type: 'phone',
        required: false,
        maxLength: 20,
        placeholder: '9876543210',
        pattern: '[0-9 ()-]{6,20}',
        countryCodeKey: 'country_code',
        options: this.countryCodeOptions,
      },
      { key: 'pincode', label: 'PIN code', type: 'text', maxLength: 6, pattern: '[0-9]{6}', placeholder: '6-digit PIN code' },
      { key: 'address_line', label: 'Address line / area', type: 'textarea', placeholder: 'Building, street, area' },
      { key: 'city', label: 'City', type: 'text', maxLength: 120, placeholder: 'City' },
      { key: 'state', label: 'State', type: 'text', maxLength: 120, placeholder: 'State' },      { key: 'gst_number', label: 'GSTIN', type: 'text', maxLength: 15, placeholder: 'GST registration number', optionalLabel: 'Optional' },
    ];
  }

  private normalizeContactNumber(countryCode: string, value: string): string | null {
    const compact = value.trim().replace(/[\s().-]/g, '');
    if (!compact) return null;
    if (!/^\d{6,15}$/.test(compact)) return null;
    return `${countryCode}${compact}`;
  }

  private splitContactNumber(value: string | null): { country_code: string; phone: string } {
    if (!value) return { country_code: '+91', phone: '' };
    const option = this.countryCodeOptions.find(candidate => value.startsWith(candidate.value));
    if (!option) return { country_code: '+91', phone: value.replace(/^\+/, '') };
    return {
      country_code: option.value,
      phone: value.slice(option.value.length).replace(/[\s().-]/g, ''),
    };
  }

  brokerName(id: string): string {
    return this.brokers().find(broker => broker.id === id)?.name ?? '';
  }

  saveParty(): void {
    if (this.partyForm.pincode.trim() && !/^\d{6}$/.test(this.partyForm.pincode.trim())) {
      this.error.set('Enter a valid 6-digit PIN code.');
      return;
    }
    const name = this.partyForm.name.trim();
    if (this.partySaving() || !name) return;

    const phone = this.normalizeContactNumber(this.partyForm.country_code, this.partyForm.phone);
    if (this.partyForm.phone.trim() && !phone) {
      this.error.set('Enter a valid contact number');
      return;
    }

    const partyId = this.editingPartyId();
    const payload = {
      name,
      phone,
      address_line: this.partyForm.address_line.trim() || null,
      city: this.partyForm.city.trim() || null,
      state: this.partyForm.state.trim() || null,
      pincode: this.partyForm.pincode.trim() || null,
      gst_number: this.partyForm.gst_number.trim().toUpperCase() || null,
    };
    this.partySaving.set(true);
    this.error.set('');
    this.success.set('');
    const saveRequest = partyId
      ? this.api.patch<Party>(`/parties/${partyId}`, payload)
      : this.api.post<Party>('/parties', payload);
    saveRequest.subscribe({
      next: party => {
        this.parties.update(parties => {
          const updated = partyId
            ? parties.map(existing => existing.id === party.id ? party : existing)
            : [...parties, party];
          return updated.sort((a, b) => a.name.localeCompare(b.name));
        });
        this.resetPartyForm();
        this.partySaving.set(false);
        this.success.set(`Party ${partyId ? 'updated' : 'added'}: ${party.name}`);
      },
      error: error => {
        this.partySaving.set(false);
        this.error.set(error?.error?.detail ?? `Could not ${partyId ? 'update' : 'add'} party`);
      },
    });
  }

  editParty(partyId: string): void {
    if (this.user()?.role !== 'admin' || this.partySaving()) return;
    const party = this.parties().find(candidate => candidate.id === partyId);
    if (!party) return;
    const contact = this.splitContactNumber(party.phone);
    this.partyForm = {
      name: party.name,
      country_code: contact.country_code,
      phone: contact.phone,
      address_line: party.address_line ?? '', city: party.city ?? '', state: party.state ?? '', pincode: party.pincode ?? '',
      gst_number: party.gst_number ?? '',
    };
    this.editingPartyId.set(party.id);
    this.error.set('');
    this.success.set('');
  }

  cancelPartyEdit(): void {
    if (this.partySaving()) return;
    this.resetPartyForm();
  }

  private resetPartyForm(): void {
    this.partyForm = { name: '', country_code: '+91', phone: '', address_line: '', city: '', state: '', pincode: '', gst_number: '' };
    this.editingPartyId.set(null);
  }

  toggleMasterStatus(kind: ManagedMasterKind, id: string): void {
    switch (kind) {
      case 'party': {
        const record = this.parties().find(entry => entry.id === id);
        if (record) this.setMasterStatus(record, this.parties, this.partySaving, '/parties', 'Party', record.is_active);
        break;
      }
      case 'broker': {
        const record = this.brokers().find(entry => entry.id === id);
        if (record) this.setMasterStatus(record, this.brokers, this.brokerSaving, '/brokers', 'Broker', record.is_active);
        break;
      }
      case 'entity': {
        const record = this.legalEntities().find(entry => entry.id === id);
        if (record) this.setMasterStatus(record, this.legalEntities, this.legalEntitySaving, '/legal-entities', 'Legal entity', record.status === 'ACTIVE');
        break;
      }
      case 'item': {
        const record = this.items().find(entry => entry.id === id);
        if (record) this.setMasterStatus(record, this.items, this.itemSaving, '/items', 'Program type', record.is_active);
        break;
      }
    }
  }

  private setMasterStatus<T extends { id: string }>(
    record: T, records: WritableSignal<T[]>, saving: WritableSignal<boolean>, path: string, label: string, isActive: boolean,
  ): void {
    if (this.user()?.role !== 'admin' || saving()) return;
    const name = 'legal_name' in record ? String(record.legal_name) : 'name' in record ? String(record.name) : record.id;
    const action = isActive ? 'Deactivate' : 'Reactivate';
    const impact = isActive
      ? 'New transactions and payments will require reactivation. Existing records will be kept.'
      : 'It will be available for new use again.';
    if (!window.confirm(`${action} ${label.toLowerCase()} "${name}"? ${impact}`)) return;
    saving.set(true);
    this.error.set('');
    this.success.set('');
    this.api.patch<T>(`${path}/${record.id}/status`, { is_active: !isActive }).subscribe({
      next: updated => {
        records.update(entries => entries.map(entry => entry.id === updated.id ? updated : entry));
        if (path === '/parties' && isActive && this.selectedRatePartyId() === record.id) this.selectRateParty('');
        if (path === '/items' && isActive && this.selectedRateItemId() === record.id) this.selectRateItem('');
        saving.set(false);
        this.success.set(`${label} ${isActive ? 'deactivated' : 'reactivated'}: ${name}`);
      },
      error: error => {
        saving.set(false);
        this.error.set(error?.error?.detail ?? `Could not ${action.toLowerCase()} ${label.toLowerCase()}.`);
      },
    });
  }

  deleteMaster(kind: ManagedMasterKind, id: string): void {
    switch (kind) {
      case 'party': {
        const record = this.parties().find(entry => entry.id === id);
        if (record) this.deleteUnusedMaster(record, this.parties, this.partySaving, '/parties', 'Party', record.name,
          () => {
            if (this.editingPartyId() === id) this.resetPartyForm();
            if (this.selectedRatePartyId() === id) this.selectRateParty('');
          });
        break;
      }
      case 'broker': {
        const record = this.brokers().find(entry => entry.id === id);
        if (record) this.deleteUnusedMaster(record, this.brokers, this.brokerSaving, '/brokers', 'Broker', record.name,
          () => { if (this.editingBrokerId() === id) this.resetBrokerForm(); });
        break;
      }
      case 'entity': {
        const record = this.legalEntities().find(entry => entry.id === id);
        if (record) this.deleteUnusedMaster(record, this.legalEntities, this.legalEntitySaving, '/legal-entities', 'Legal entity', record.legal_name,
          () => { if (this.editingLegalEntityId() === id) this.resetLegalEntityForm(); });
        break;
      }
      case 'item': {
        const record = this.items().find(entry => entry.id === id);
        if (record) this.deleteUnusedMaster(record, this.items, this.itemSaving, '/items', 'Program type', record.name,
          () => {
            if (this.editingItemId() === id) this.resetItemForm();
            if (this.selectedRateItemId() === id) this.selectRateItem('');
          });
        break;
      }
    }
  }

  private deleteUnusedMaster<T extends { id: string }>(
    record: T, records: WritableSignal<T[]>, saving: WritableSignal<boolean>,
    path: string, label: string, name: string, afterDelete: () => void,
  ): void {
    if (this.user()?.role !== 'admin' || saving()) return;
    if (!window.confirm(`Permanently delete ${label.toLowerCase()} "${name}"? This cannot be undone. Records in use cannot be deleted; deactivate them instead.`)) return;
    saving.set(true);
    this.error.set('');
    this.success.set('');
    this.api.delete<void>(`${path}/${record.id}`).subscribe({
      next: () => {
        records.update(entries => entries.filter(entry => entry.id !== record.id));
        afterDelete();
        saving.set(false);
        this.success.set(`${label} deleted: ${name}`);
      },
      error: error => {
        saving.set(false);
        this.error.set(error?.error?.detail ?? `Could not delete ${label.toLowerCase()}.`);
      },
    });
  }

  saveFactory(): void {
    if (this.factoryForm.pincode.trim() && !/^\d{6}$/.test(this.factoryForm.pincode.trim())) {
      this.error.set('Enter a valid 6-digit PIN code.');
      return;
    }
    const name = this.factoryForm.name.trim();
    if (this.factorySaving() || !name) return;

    const factoryId = this.editingFactoryId();
    const payload = {
      name,
      address_line: this.factoryForm.address_line.trim() || null,
      city: this.factoryForm.city.trim() || null,
      state: this.factoryForm.state.trim() || null,
      pincode: this.factoryForm.pincode.trim() || null,
    };
    this.factorySaving.set(true);
    this.error.set('');
    this.success.set('');
    const saveRequest = factoryId
      ? this.api.patch<Factory>(`/factories/${factoryId}`, payload)
      : this.api.post<Factory>('/factories', payload);
    saveRequest.subscribe({
      next: factory => {
        this.factories.update(factories => {
          const updated = factoryId
            ? factories.map(existing => existing.id === factory.id ? factory : existing)
            : [...factories, factory];
          return updated.sort((a, b) => a.name.localeCompare(b.name));
        });
        this.resetFactoryForm();
        this.factorySaving.set(false);
        this.success.set(`Factory ${factoryId ? 'updated' : 'added'}: ${factory.name}`);
      },
      error: error => {
        this.factorySaving.set(false);
        this.error.set(error?.error?.detail ?? `Could not ${factoryId ? 'update' : 'add'} factory`);
      },
    });
  }

  editFactory(factoryId: string): void {
    if (this.user()?.role !== 'admin' || this.factorySaving()) return;
    const factory = this.factories().find(candidate => candidate.id === factoryId);
    if (!factory) return;
    this.factoryForm = { name: factory.name, address_line: factory.address_line ?? '', city: factory.city ?? '', state: factory.state ?? '', pincode: factory.pincode ?? '' };
    this.editingFactoryId.set(factory.id);
    this.error.set('');
    this.success.set('');
  }

  toggleFactoryStatus(factoryId: string): void {
    if (this.user()?.role !== 'admin' || this.factorySaving()) return;
    const factory = this.factories().find(candidate => candidate.id === factoryId);
    if (!factory) return;
    const isActive = !factory.is_active;
    const action = isActive ? 'Reactivate' : 'Deactivate';
    const impact = isActive
      ? 'It will be available for new receipts again.'
      : 'It will no longer be available for new receipts. Existing receipts will be kept.';
    if (!window.confirm(`${action} factory "${factory.name}"? ${impact}`)) return;
    this.factorySaving.set(true);
    this.error.set('');
    this.success.set('');
    this.api.patch<Factory>(`/factories/${factory.id}/status`, { is_active: isActive }).subscribe({
      next: updated => {
        this.factories.update(factories => factories.map(entry => entry.id === updated.id ? updated : entry));
        this.factorySaving.set(false);
        this.success.set(`Factory ${isActive ? 'reactivated' : 'deactivated'}: ${updated.name}`);
      },
      error: error => {
        this.factorySaving.set(false);
        this.error.set(error?.error?.detail ?? `Could not ${action.toLowerCase()} factory.`);
      },
    });
  }

  deleteFactory(factoryId: string): void {
    if (this.user()?.role !== 'admin' || this.factorySaving()) return;
    const factory = this.factories().find(candidate => candidate.id === factoryId);
    if (!factory || !window.confirm(
      `Permanently delete factory "${factory.name}"? This cannot be undone. Factories used by receipts cannot be deleted; deactivate them instead.`
    )) return;
    this.factorySaving.set(true);
    this.error.set('');
    this.success.set('');
    this.api.delete<void>(`/factories/${factory.id}`).subscribe({
      next: () => {
        this.factories.update(factories => factories.filter(entry => entry.id !== factory.id));
        if (this.editingFactoryId() === factory.id) this.resetFactoryForm();
        this.factorySaving.set(false);
        this.success.set(`Factory deleted: ${factory.name}`);
      },
      error: error => {
        this.factorySaving.set(false);
        this.error.set(error?.error?.detail ?? 'Could not delete factory.');
      },
    });
  }

  cancelFactoryEdit(): void {
    if (this.factorySaving()) return;
    this.resetFactoryForm();
  }

  private resetFactoryForm(): void {
    this.factoryForm = { name: '', address_line: '', city: '', state: '', pincode: '' };
    this.editingFactoryId.set(null);
  }

  saveBroker(): void {
    if (this.brokerForm.pincode.trim() && !/^\d{6}$/.test(this.brokerForm.pincode.trim())) {
      this.error.set('Enter a valid 6-digit PIN code.');
      return;
    }
    const name = this.brokerForm.name.trim();
    if (this.brokerSaving() || !name) return;

    const phone = this.normalizeContactNumber(this.brokerForm.country_code, this.brokerForm.phone);
    if (this.brokerForm.phone.trim() && !phone) {
      this.error.set('Enter a valid contact number');
      return;
    }

    const brokerId = this.editingBrokerId();
    const payload = {
      name,
      phone,
      address_line: this.brokerForm.address_line.trim() || null,
      city: this.brokerForm.city.trim() || null,
      state: this.brokerForm.state.trim() || null,
      pincode: this.brokerForm.pincode.trim() || null,
      default_brokerage_rate: Number(this.brokerForm.default_brokerage_rate),
    };
    this.brokerSaving.set(true);
    this.error.set('');
    this.success.set('');
    const saveRequest = brokerId
      ? this.api.patch<Broker>(`/brokers/${brokerId}`, payload)
      : this.api.post<Broker>('/brokers', payload);
    saveRequest.subscribe({
      next: broker => {
        this.brokers.update(brokers => {
          const updated = brokerId
            ? brokers.map(existing => existing.id === broker.id ? broker : existing)
            : [...brokers, broker];
          return updated.sort((a, b) => a.name.localeCompare(b.name));
        });
        this.buildPartyFields();
        this.resetBrokerForm();
        this.brokerSaving.set(false);
        this.success.set(`Broker ${brokerId ? 'updated' : 'added'}: ${broker.name}`);
      },
      error: error => {
        this.brokerSaving.set(false);
        this.error.set(error?.error?.detail ?? `Could not ${brokerId ? 'update' : 'add'} broker`);
      },
    });
  }

  selectBrokerTab(tab: 'overview' | 'ledger'): void {
    this.brokerTab.set(tab);
    if (tab === 'ledger') this.loadBrokerLedgers();
  }

  loadBrokerLedgers(): void {
    const brokers = this.brokers();
    this.allBrokerLedgers.set([]);
    if (!brokers.length) {
      this.brokerLedgerLoading.set(false);
      return;
    }
    this.brokerLedgerLoading.set(true);
    forkJoin(brokers.map(broker => this.api.getBrokerLedger(broker.id))).subscribe({
      next: ledgers => {
        this.allBrokerLedgers.set(brokers.map((broker, index) => ({ broker, ledger: ledgers[index] })));
        this.brokerLedgerLoading.set(false);
      },
      error: () => {
        this.brokerLedgerLoading.set(false);
        this.error.set('Could not load brokerage ledger.');
      },
    });
  }

  toggleLedgerBroker(brokerId: string, checked: boolean): void {
    this.selectedBrokerIds.update(selected => checked
      ? [...selected, brokerId]
      : selected.filter(id => id !== brokerId));
  }

  ledgerStatus(entry: BrokerLedgerEntry): string {
    if (entry.entry_type === 'PARTY_PAID') return 'Paid by party';
    if (entry.entry_type === 'ACCRUAL') return 'To be payable';
    if (entry.entry_type === 'PAYMENT') return 'Paid';
    if (entry.entry_type === 'REVERSAL') return 'Reversed';
    return 'Adjustment';
  }

  exportBrokerLedger(): void {
    const rows = [
      ['Date', 'Broker', 'Reference', 'Party', 'Status', 'Brokerage', 'Balance effect'],
      ...this.brokerLedgerEntries().map(entry => [
        entry.entry_date, entry.brokerName, entry.reference ?? '', entry.party_name ?? '',
        this.ledgerStatus(entry), String(entry.brokerage_amount), String(entry.signed_amount),
      ]),
      ['', '', '', '', 'Payable balance', '', this.brokerPayableBalance().toFixed(2)],
    ];
    const csv = rows.map(row => row.map(value => {
      const text = /^[\s]*[=+@\-]/.test(value) && !/^-\d+(\.\d+)?$/.test(value) ? `'${value}` : value;
      return `"${text.replaceAll('"', '""')}"`;
    }).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'brokerage-ledger.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  selectBrokerLedger(brokerId: string): void {
    this.selectedBrokerId.set(brokerId);
    this.brokerLedgerLoading.set(true);
    this.api.getBrokerLedger(brokerId).subscribe({
      next: ledger => {
        this.brokerLedger.set(ledger);
        this.brokerLedgerLoading.set(false);
      },
      error: () => this.brokerLedgerLoading.set(false),
    });
  }

  recordBrokerPayment(): void {
    const brokerId = this.selectedBrokerId();
    const amount = Number(this.brokerPaymentForm.amount);
    if (!brokerId || !Number.isFinite(amount) || amount <= 0) return;
    this.api.recordBrokerPayment(brokerId, {
      entry_date: this.brokerPaymentForm.entry_date,
      amount,
      reference: this.brokerPaymentForm.reference.trim() || null,
      notes: this.brokerPaymentForm.notes.trim() || null,
    }).subscribe({
      next: () => {
        this.brokerPaymentForm = { entry_date: new Date().toISOString().slice(0, 10), amount: '', reference: '', notes: '' };
        this.selectBrokerLedger(brokerId);
      },
    });
  }

  editBroker(brokerId: string): void {
    if (this.user()?.role !== 'admin' || this.brokerSaving()) return;
    const broker = this.brokers().find(candidate => candidate.id === brokerId);
    if (!broker) return;
    const contact = this.splitContactNumber(broker.phone);
    this.brokerForm = {
      name: broker.name,
      country_code: contact.country_code,
      phone: contact.phone,
      address_line: broker.address_line ?? '', city: broker.city ?? '', state: broker.state ?? '', pincode: broker.pincode ?? '',
      default_brokerage_rate: broker.default_brokerage_rate,
    };
    this.editingBrokerId.set(broker.id);
    this.error.set('');
    this.success.set('');
  }

  cancelBrokerEdit(): void {
    if (this.brokerSaving()) return;
    this.resetBrokerForm();
  }

  private resetBrokerForm(): void {
    this.brokerForm = { name: '', country_code: '+91', phone: '', address_line: '', city: '', state: '', pincode: '', default_brokerage_rate: 2 };
    this.editingBrokerId.set(null);
  }

  openChallanEditor(receipt: Receipt): void {
    const line = receipt.lines[0];
    this.error.set('');
    this.success.set('');
    this.challanForm = {
      challan_number: receipt.challan_number ?? '',
      challan_date: receipt.challan_date ?? '',
    };
    this.editReceiptForm = {
      party_id: receipt.party_id ?? '',
      factory_id: receipt.factory_id,
      item_id: line?.item_id ?? null,
      receipt_date: receipt.receipt_date,
      lr_number: receipt.lr_number,
      lr_date: receipt.lr_date ?? '',
      saree_description: receipt.saree_description ?? '',
      challan_number: receipt.challan_number ?? '',
      challan_date: receipt.challan_date ?? '',
      quantity_received: line?.quantity_received ?? 1,
      total_item_quantity: receipt.total_item_quantity ?? line?.quantity_received ?? null,
      bale_number: line?.bale_number ?? '',
      notes: receipt.notes ?? '',
      program_allocation: Boolean(line?.item_details.length),
      item_details: line?.item_details.map(detail => ({
        item_id: detail.item_id,
        quantity: detail.quantity,
      })) ?? [],
    };
    this.editingReceiptId.set(receipt.id);
  }

  closeChallanEditor(): void {
    if (this.challanSaving()) return;
    this.editingReceiptId.set(null);
  }

  deleteParcel(): void {
    const receiptId = this.editingReceiptId();
    if (this.challanSaving() || !receiptId) return;

    const receipt = this.receipts().find(item => item.id === receiptId);
    if (!receipt) return;
    if (typeof window !== 'undefined' && typeof window.confirm === 'function'
      && !window.confirm(`Delete inward parcel ${receipt.receipt_number}? This cannot be undone.`)) return;

    this.challanSaving.set(true);
    this.error.set('');
    this.success.set('');
    this.api.delete<void>(`/receipts/${receiptId}`).subscribe({
      next: () => {
        this.receipts.update(receipts => receipts.filter(item => item.id !== receiptId));
        this.editingReceiptId.set(null);
        this.challanSaving.set(false);
        this.success.set(`Inward parcel deleted: ${receipt.receipt_number}`);
      },
      error: error => {
        this.challanSaving.set(false);
        this.error.set(error?.error?.detail ?? 'Could not delete inward parcel');
      },
    });
  }

  hasReceiptOutwardDocuments(receipt: Receipt): boolean {
    return this.outwardDocuments().some(document =>
      document.lines.some(line => receipt.lines.some(receiptLine => line.receipt_line_id === receiptLine.id))
    );
  }

  saveChallan(): void {
    const receiptId = this.editingReceiptId();
    const form = this.editReceiptForm;
    if (this.challanSaving() || !receiptId) return;
    const receipt = this.receipts().find(item => item.id === receiptId);
    // Records saved before LR Date existed can still be corrected without one.
    const invalid = this.inwardError(form);
    if (invalid) {
      this.error.set(invalid);
      return;
    }
    const dispatchWarning = receipt && this.hasReceiptOutwardDocuments(receipt)
      ? ' This parcel is linked to an outward document; party, factory, item, and bale cannot be changed.'
      : '';
    if (typeof window !== 'undefined' && typeof window.confirm === 'function'
      && !window.confirm(`Save the corrected inward parcel details?${dispatchWarning}`)) return;

    this.challanSaving.set(true);
    this.error.set('');
    this.success.set('');
    this.api.put<Receipt>(`/receipts/${receiptId}`, this.inwardPayload(form)).subscribe({
      next: updatedReceipt => {
        this.receipts.update(receipts =>
          receipts.map(receipt => receipt.id === updatedReceipt.id ? updatedReceipt : receipt));
        this.editingReceiptId.set(null);
        this.challanSaving.set(false);
        this.success.set(`Inward parcel updated: ${updatedReceipt.receipt_number}`);
      },
      error: error => {
        this.challanSaving.set(false);
        this.error.set(error?.error?.detail ?? 'Could not update inward parcel');
      },
    });
  }

  saveReceipt(): void {
    if (this.saving()) return;
    const invalid = this.inwardError(this.form);
    if (invalid) {
      this.error.set(invalid);
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.api.post<Receipt>('/receipts', this.inwardPayload(this.form)).subscribe({
      next: receipt => {
        this.receipts.update(items => [receipt, ...items]);
        this.success.set(`Inward recorded: ${receipt.receipt_number}`);
        this.saving.set(false);
        this.modal.set(false);
      },
      error: error => {
        this.saving.set(false);
        this.error.set(error?.error?.detail ?? 'Could not record inward');
      },
    });
  }

  partyName(id: string | null): string {
    return this.parties().find(party => party.id === id)?.name ?? '';
  }

  itemName(id: string): string {
    const item = this.items().find(candidate => candidate.id === id);
    return item ? this.itemDisplayName(item) : '';
  }

  receiptPieces(receipt: Receipt): number {
    if (receipt.total_item_quantity != null) return receipt.total_item_quantity;
    return receipt.lines.reduce((sum, line) => sum + line.quantity_received, 0);
  }

  initials(name: string): string {
    return name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  }
}
