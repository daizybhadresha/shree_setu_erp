import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  ApiService,
  AvailableStock,
  Broker,
  Factory,
  Item,
  ItemCategory,
  LegalEntity,
  OutwardDocument,
  PairedOutwardResponse,
  Party,
  PartyItemRate,
  Receipt,
  User,
} from './api.service';
import {
  MasterDataEntry,
  MasterDataField,
  MasterDataPanelComponent,
} from './master-data-panel.component';

type PageId = 'home' | 'inward' | 'outward' | 'parties' | 'brokers' | 'factories' | 'entities' | 'items';
type OutwardDocumentType = OutwardDocument['document_type'];

interface OutwardFormLine {
  item_id: string;
  receipt_line_id: string;
  quantity: number;
  unit_rate: number;
  tax_rate: number;
}

interface ReceiptItemFormLine {
  item_id: string;
  quantity: number;
}

@Component({
  imports: [CommonModule, FormsModule, MasterDataPanelComponent],
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App {
  private readonly api = inject(ApiService);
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
  readonly itemMasterTab = signal<'items' | 'categories'>('items');
  readonly itemSaving = signal(false);
  readonly itemCategorySaving = signal(false);
  readonly editingItemId = signal<string | null>(null);
  readonly factorySaving = signal(false);
  readonly editingFactoryId = signal<string | null>(null);
  readonly brokerSaving = signal(false);
  readonly editingBrokerId = signal<string | null>(null);
  readonly editingReceiptId = signal<string | null>(null);
  readonly challanSaving = signal(false);
  readonly legalEntitySaving = signal(false);
  readonly editingLegalEntityId = signal<string | null>(null);
  readonly outwardSaving = signal(false);
  readonly outwardFormOpen = signal(false);
  readonly printDocuments = signal<OutwardDocument[]>([]);
  readonly rejectReturnItemId = '__reject_return__';
  readonly selectedRatePartyId = signal('');
  readonly partyItemRates = signal<PartyItemRate[]>([]);
  readonly selectedRateCategory = signal('');
  readonly selectedRateItemId = signal('');
  readonly rateSaving = signal(false);

  organisation = localStorage.getItem('shree_setu_org') ?? '';
  loginEmail = '';
  loginPassword = '';
  loginBusy = false;
  partyForm = { name: '', country_code: '+91', phone: '', address: '', gst_number: '', broker_id: '' };
  itemForm = { name: '', category_id: '', description: '', base_uom: 'PCS' };
  itemCategoryForm = { name: '' };
  partyItemRateForm = {
    agreed_rate: '',
    effective_from: new Date().toISOString().slice(0, 10),
    is_active: true,
  };
  factoryForm = { name: '', address: '' };
  brokerForm = { name: '', country_code: '+91', phone: '', address: '' };
  legalEntityForm = {
    legal_name: '',
    address: '',
    mobile_number: '',
    pan: '',
    gstin: '',
    entity_type: 'PRIVATE_LIMITED_COMPANY',
    status: 'ACTIVE',
  };
  outwardForm = {
    entity_id: '',
    party_id: '',
    document_date: new Date().toISOString().slice(0, 10),
    notes: '',
  };
  outwardLines: OutwardFormLine[] = [this.newOutwardLine()];
  challanForm = { challan_number: '', challan_date: '' };
  editReceiptForm = {
    party_id: '',
    factory_id: '',
    item_id: null as string | null,
    receipt_date: '',
    lr_number: '',
    challan_number: '',
    challan_date: '',
    quantity_received: 1,
    total_item_quantity: 1,
    bale_number: '',
    notes: '',
    item_details: [] as ReceiptItemFormLine[],
  };
  partyFields: MasterDataField[] = [];
  readonly factoryFields: MasterDataField[] = [
    { key: 'name', label: 'Factory name *', type: 'text', required: true, maxLength: 160, placeholder: 'Factory name' },
    { key: 'address', label: 'Address', type: 'textarea', placeholder: 'Factory address' },
  ];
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
  readonly brokerFields: MasterDataField[] = [
    { key: 'name', label: 'Broker name *', type: 'text', required: true, maxLength: 200, placeholder: 'Broker name' },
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
    { key: 'address', label: 'Address', type: 'textarea', placeholder: 'Broker address' },
  ];
  readonly legalEntityFields: MasterDataField[] = [
    { key: 'legal_name', label: 'Legal name *', type: 'text', required: true, maxLength: 200, placeholder: 'Registered legal name' },
    { key: 'address', label: 'Address', type: 'textarea', placeholder: 'Business address', optionalLabel: 'Optional' },
    { key: 'mobile_number', label: 'Mobile number', type: 'text', maxLength: 40, placeholder: '+91 9876543210', optionalLabel: 'Optional' },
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
      { key: 'name', label: 'Item name *', type: 'text', required: true, maxLength: 160, placeholder: 'Plain Silk Saree' },
      {
        key: 'category_id',
        label: 'Category *',
        type: 'select',
        required: true,
        options: this.categories()
          .filter(category => category.is_active)
          .map(category => ({ value: category.id, label: category.name })),
      },
      { key: 'description', label: 'Description', type: 'textarea', placeholder: 'Plain silk saree' },
      {
        key: 'base_uom',
        label: 'Base UOM *',
        type: 'select',
        required: true,
        options: [
          { value: 'PCS', label: 'PCS — Piece' },
          { value: 'MTR', label: 'MTR — Meter' },
          { value: 'KG', label: 'KG — Kilogram' },
          { value: 'G', label: 'G — Gram' },
          { value: 'LTR', label: 'LTR — Litre' },
          { value: 'ML', label: 'ML — Millilitre' },
          { value: 'CONE', label: 'CONE — Cone' },
          { value: 'SET', label: 'SET — Set' },
          { value: 'DOZEN', label: 'DOZEN' },
          { value: 'ROLL', label: 'ROLL' },
          { value: 'BOX', label: 'BOX' },
          { value: 'PAIR', label: 'PAIR' },
          { value: 'BUNDLE', label: 'BUNDLE' },
        ],
      },
    ];
  }
  readonly itemCategoryFields: MasterDataField[] = [
    { key: 'name', label: 'Category name *', type: 'text', required: true, maxLength: 100, placeholder: 'Raw Materials' },
  ];

  parties = signal<Party[]>([]);
  brokers = signal<Broker[]>([]);
  legalEntities = signal<LegalEntity[]>([]);
  factories = signal<Factory[]>([]);
  receipts = signal<Receipt[]>([]);
  outwardDocuments = signal<OutwardDocument[]>([]);
  availableStock = signal<AvailableStock[]>([]);
  items = signal<Item[]>([]);
  categories = signal<ItemCategory[]>([]);

  form = {
    party_id: '',
    factory_id: '',
    item_id: null as string | null,
    receipt_date: new Date().toISOString().slice(0, 10),
    lr_number: '',
    bale_number: '',
    quantity_received: 1,
    total_item_quantity: 1,
    challan_number: '',
    challan_date: '',
    notes: '',
    item_details: [] as ReceiptItemFormLine[],
  };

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
  readonly partyPanelEntries = computed<MasterDataEntry[]>(() =>
    this.parties().map(party => ({
      id: party.id,
      name: party.name,
      details: [
        party.phone,
        party.broker_id ? `Broker: ${this.brokerName(party.broker_id)}` : null,
        party.gst_number ? `GSTIN ${party.gst_number}` : null,
      ]
        .filter((detail): detail is string => Boolean(detail))
        .join(' · '),
    })));
  readonly brokerPanelEntries = computed<MasterDataEntry[]>(() =>
    this.brokers().map(broker => ({
      id: broker.id,
      name: broker.name,
      details: [broker.phone, broker.address].filter((detail): detail is string => Boolean(detail)).join(' · '),
    })));
  readonly factoryPanelEntries = computed<MasterDataEntry[]>(() =>
    this.factories().map(factory => ({
      id: factory.id,
      name: factory.name,
      details: factory.address ?? '',
    })));
  readonly legalEntityPanelEntries = computed<MasterDataEntry[]>(() =>
    this.legalEntities().map(entity => ({
      id: entity.id,
      name: entity.legal_name,
      details: [entity.pan, entity.gstin, entity.entity_type, entity.status]
        .filter((detail): detail is string => Boolean(detail))
        .join(' · '),
    })));
  readonly itemPanelEntries = computed<MasterDataEntry[]>(() =>
    this.items().map(item => ({
      id: item.id,
      name: item.name,
      details: [item.category, item.base_uom, item.description]
        .filter((detail): detail is string => Boolean(detail))
        .join(' · '),
    })));
  readonly itemCategoryPanelEntries = computed<MasterDataEntry[]>(() =>
    this.categories().map(category => ({
      id: category.id,
      name: category.name,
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
    { id: 'outward', label: 'Outward' },
    { id: 'parties', label: 'Parties' },
    { id: 'items', label: 'Item Master' },
    { id: 'brokers', label: 'Brokers' },
    { id: 'entities', label: 'Legal Entities' },
    { id: 'factories', label: 'Factories' },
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
      parties: this.api.get<Party[]>('/parties'),
      brokers: this.api.get<Broker[]>('/brokers'),
      legalEntities: this.api.get<LegalEntity[]>('/legal-entities'),
      factories: this.api.get<Factory[]>('/factories'),
      items: this.api.get<Item[]>('/items'),
      itemCategories: this.api.get<ItemCategory[]>('/item-categories'),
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
        this.categories.set(data.itemCategories);
        if (!this.itemForm.category_id) {
          this.itemForm.category_id = data.itemCategories.find(category => category.is_active)?.id ?? '';
        }
        this.receipts.set(data.receipts);
        this.outwardDocuments.set(data.outwardDocuments);
        this.availableStock.set(data.availableStock);
        this.partyItemRates.set(data.partyItemRates);
        const selectedPartyId = this.parties().some(party => party.id === this.selectedRatePartyId())
          ? this.selectedRatePartyId()
          : this.parties()[0]?.id ?? '';
        this.selectedRatePartyId.set(selectedPartyId);
        if (this.items().length && !this.selectedRateCategory()) {
          this.selectedRateCategory.set(this.itemCategories()[0] ?? '');
        }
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
    this.form = {
      party_id: '',
      factory_id: '',
      item_id: null,
      receipt_date: new Date().toISOString().slice(0, 10),
      lr_number: '',
      bale_number: '',
      quantity_received: 1,
      total_item_quantity: 1,
      challan_number: '',
      challan_date: '',
      notes: '',
      item_details: [],
    };
    this.modal.set(true);
  }

  closeModal(): void {
    if (!this.saving()) this.modal.set(false);
  }

  selectPage(page: PageId): void {
    this.activePage.set(page);
    if (page === 'parties') this.partyTab.set('overview');
    this.search.set('');
    this.error.set('');
    this.success.set('');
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

  itemCategories(): string[] {
    return [...new Set(this.items()
      .filter(item => item.is_active)
      .map(item => item.category.trim())
      .filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  }

  itemsForRateCategory(): Item[] {
    return this.items()
      .filter(item => item.is_active && item.category === this.selectedRateCategory())
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  selectableItems(): Item[] {
    return this.items().filter(item => item.is_active);
  }

  selectableSareeItems(): Item[] {
    return this.selectableItems().filter(item => item.base_uom.toUpperCase() === 'PCS');
  }

  receiptItemTotal(lines: ReceiptItemFormLine[]): number {
    return lines.reduce((total, line) => {
      const quantity = Number(line.quantity);
      return Number.isInteger(quantity) && quantity > 0 ? total + quantity : total;
    }, 0);
  }

  receiptItemsValid(lines: ReceiptItemFormLine[]): boolean {
    return lines.every(line =>
      Boolean(line.item_id) &&
      Number.isInteger(Number(line.quantity)) &&
      Number(line.quantity) > 0);
  }

  addReceiptItemLine(editing = false): void {
    const lines = editing ? this.editReceiptForm.item_details : this.form.item_details;
    const updated = [...lines, { item_id: '', quantity: 1 }];
    if (editing) this.editReceiptForm.item_details = updated;
    else this.form.item_details = updated;
  }

  removeReceiptItemLine(index: number, editing = false): void {
    const lines = editing ? this.editReceiptForm.item_details : this.form.item_details;
    const updated = lines.filter((_line, lineIndex) => lineIndex !== index);
    if (editing) this.editReceiptForm.item_details = updated;
    else this.form.item_details = updated;
  }

  itemDisplayName(item: Item): string {
    if (!item.parent_item_id) return item.name;
    const parentName = this.items().find(candidate => candidate.id === item.parent_item_id)?.name;
    return parentName ? `${parentName} · ${item.name}` : item.name;
  }

  selectRateCategory(category: string): void {
    this.selectedRateCategory.set(category);
    this.selectRateItem('');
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

  ratesForSelectedPartyAndCategory(): PartyItemRate[] {
    return this.partyItemRates()
      .filter(rate => {
        const item = this.items().find(candidate => candidate.id === rate.item_id);
        return rate.party_id === this.selectedRatePartyId() &&
          item?.category === this.selectedRateCategory();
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
      this.error.set('Select a party, category, and item, then enter a valid rate and effective date.');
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
    const payload = {
      name: this.itemForm.name.trim(),
      category_id: this.itemForm.category_id,
      description: this.itemForm.description.trim() || null,
      base_uom: this.itemForm.base_uom.trim().toUpperCase(),
    };
    if (!payload.name || !payload.category_id || !payload.base_uom) {
      this.error.set('Enter an item name and select a category and base UOM.');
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
        this.success.set(`Item ${itemId ? 'updated' : 'added'}: ${item.name}`);
      },
      error: error => {
        this.itemSaving.set(false);
        this.error.set(error?.error?.detail ?? `Could not ${itemId ? 'update' : 'add'} item.`);
      },
    });
  }

  saveItemCategory(): void {
    if (this.itemCategorySaving()) return;
    const name = this.itemCategoryForm.name.trim();
    if (!name) {
      this.error.set('Enter a category name.');
      return;
    }

    this.itemCategorySaving.set(true);
    this.error.set('');
    this.success.set('');
    this.api.post<ItemCategory>('/item-categories', { name }).subscribe({
      next: category => {
        this.categories.update(categories =>
          [...categories, category].sort((a, b) => a.name.localeCompare(b.name)));
        if (!this.itemForm.category_id) this.itemForm.category_id = category.id;
        this.itemCategoryForm = { name: '' };
        this.itemCategorySaving.set(false);
        this.success.set(`Category added: ${category.name}`);
      },
      error: error => {
        this.itemCategorySaving.set(false);
        this.error.set(error?.error?.detail ?? 'Could not add item category.');
      },
    });
  }

  editItem(itemId: string): void {
    if (this.user()?.role !== 'admin' || this.itemSaving()) return;
    const item = this.items().find(candidate => candidate.id === itemId);
    if (!item) return;
    this.itemForm = {
      name: item.name,
      category_id: item.category_id,
      description: item.description ?? '',
      base_uom: item.base_uom,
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
      category_id: this.categories().find(category => category.is_active)?.id ?? '',
      description: '',
      base_uom: 'PCS',
    };
    this.editingItemId.set(null);
  }

  onOutwardPartyChange(_partyId: string): void {
    this.outwardLines = this.outwardLines.map(line => ({
      receipt_line_id: '',
      item_id: '',
      quantity: 1,
      unit_rate: 0,
      tax_rate: 0,
    }));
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
      return Math.max(0, stock.available_quantity -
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
    return { ...line, unit_rate: rate?.agreed_rate ?? 0 };
  }

  private syncPartyRatesFromInvoice(document: OutwardDocument): void {
    if (document.document_type !== 'SUPPLIER_INVOICE') return;
    this.partyItemRates.update(rates => {
      const updated = [...rates];
      for (const line of document.lines) {
        if (!line.item_id) continue;
        const existingIndex = updated.findIndex(rate =>
          rate.party_id === document.party_id && rate.item_id === line.item_id);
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
    const legalName = this.legalEntityForm.legal_name.trim();
    const pan = this.legalEntityForm.pan.trim().toUpperCase();
    const gstin = this.legalEntityForm.gstin.trim().toUpperCase();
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

    const entityId = this.editingLegalEntityId();
    const payload = {
      legal_name: legalName,
      address: this.legalEntityForm.address.trim() || null,
      mobile_number: this.legalEntityForm.mobile_number.trim() || null,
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
      address: entity.address ?? '',
      mobile_number: entity.mobile_number ?? '',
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
      address: '',
      mobile_number: '',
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
      if (line.item_id !== this.rejectReturnItemId) {
        invoiceQuantityByStock.set(
          stockId,
          (invoiceQuantityByStock.get(stockId) ?? 0) + Number(line.quantity),
        );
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
        (deliveryQuantityByStock.get(stock.receipt_line_id) ?? 0) > stock.available_quantity
      ) return true;
      if (line.item_id === this.rejectReturnItemId) {
        return Number(line.unit_rate) !== 0 || Number(line.tax_rate) !== 0;
      }
      if (
        !Number.isFinite(Number(line.unit_rate)) ||
        Number(line.unit_rate) < 0 ||
        !Number.isFinite(Number(line.tax_rate)) ||
        Number(line.tax_rate) < 0 ||
        Number(line.tax_rate) > 100 ||
        (invoiceQuantityByStock.get(stock.receipt_line_id) ?? 0) >
          stock.invoice_available_quantity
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

  outwardQuantityTotal(document: OutwardDocument): number {
    return document.lines.reduce((total, line) => total + line.quantity, 0);
  }

  printOutwardDocument(document: OutwardDocument): void {
    this.printDocuments.set([document]);
  }

  printOutwardDocuments(): void {
    setTimeout(() => window.print(), 0);
  }

  closePrintDocument(): void {
    this.printDocuments.set([]);
  }

  private buildPartyFields(): void {
    this.partyFields = [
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
      { key: 'address', label: 'Address', type: 'textarea', placeholder: 'Business address' },
      { key: 'gst_number', label: 'GSTIN', type: 'text', maxLength: 15, placeholder: 'GST registration number', optionalLabel: 'Optional' },
      {
        key: 'broker_id',
        label: 'Default broker',
        type: 'select',
        optionalLabel: 'Optional',
        options: [
          { value: '', label: 'No broker' },
          ...this.brokers().map(broker => ({ value: broker.id, label: broker.name })),
        ],
      },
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
      address: this.partyForm.address.trim() || null,
      gst_number: this.partyForm.gst_number.trim().toUpperCase() || null,
      broker_id: this.partyForm.broker_id || null,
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
      address: party.address ?? '',
      gst_number: party.gst_number ?? '',
      broker_id: party.broker_id ?? '',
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
    this.partyForm = { name: '', country_code: '+91', phone: '', address: '', gst_number: '', broker_id: '' };
    this.editingPartyId.set(null);
  }

  saveFactory(): void {
    const name = this.factoryForm.name.trim();
    if (this.factorySaving() || !name) return;

    const factoryId = this.editingFactoryId();
    const payload = {
      name,
      address: this.factoryForm.address.trim() || null,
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
    this.factoryForm = { name: factory.name, address: factory.address ?? '' };
    this.editingFactoryId.set(factory.id);
    this.error.set('');
    this.success.set('');
  }

  cancelFactoryEdit(): void {
    if (this.factorySaving()) return;
    this.resetFactoryForm();
  }

  private resetFactoryForm(): void {
    this.factoryForm = { name: '', address: '' };
    this.editingFactoryId.set(null);
  }

  saveBroker(): void {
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
      address: this.brokerForm.address.trim() || null,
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

  editBroker(brokerId: string): void {
    if (this.user()?.role !== 'admin' || this.brokerSaving()) return;
    const broker = this.brokers().find(candidate => candidate.id === brokerId);
    if (!broker) return;
    const contact = this.splitContactNumber(broker.phone);
    this.brokerForm = {
      name: broker.name,
      country_code: contact.country_code,
      phone: contact.phone,
      address: broker.address ?? '',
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
    this.brokerForm = { name: '', country_code: '+91', phone: '', address: '' };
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
      party_id: receipt.party_id,
      factory_id: receipt.factory_id,
      item_id: line?.item_id ?? null,
      receipt_date: receipt.receipt_date,
      lr_number: receipt.lr_number,
      challan_number: receipt.challan_number ?? '',
      challan_date: receipt.challan_date ?? '',
      quantity_received: line?.quantity_received ?? 1,
      total_item_quantity: receipt.total_item_quantity ?? 1,
      bale_number: line?.bale_number ?? '',
      notes: receipt.notes ?? '',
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
    const totalItemQuantity = form.item_details.length
      ? this.receiptItemTotal(form.item_details)
      : Number(form.total_item_quantity);

    if (
      !form.party_id ||
      !form.factory_id ||
      !form.receipt_date ||
      !form.lr_number.trim() ||
      !form.bale_number.trim() ||
      !form.challan_number.trim() ||
      !form.challan_date ||
      !Number.isInteger(Number(form.quantity_received)) ||
      Number(form.quantity_received) < 1 ||
      !Number.isInteger(totalItemQuantity) ||
      totalItemQuantity < 1 ||
      (form.item_details.length > 0 && !this.receiptItemsValid(form.item_details))
    ) {
      this.error.set('Complete the party, factory, receipt date, LR, bale, challan, and valid quantities.');
      return;
    }
    const receipt = this.receipts().find(item => item.id === receiptId);
    const dispatchWarning = receipt && this.hasReceiptOutwardDocuments(receipt)
      ? ' This parcel is linked to an outward document; party, factory, item, and bale cannot be changed.'
      : '';
    if (typeof window !== 'undefined' && typeof window.confirm === 'function'
      && !window.confirm(`Save the corrected inward parcel details?${dispatchWarning}`)) return;

    this.challanSaving.set(true);
    this.error.set('');
    this.success.set('');
    this.api.put<Receipt>(`/receipts/${receiptId}`, {
      party_id: form.party_id,
      factory_id: form.factory_id,
      receipt_date: form.receipt_date,
      lr_number: form.lr_number.trim(),
      challan_number: form.challan_number.trim(),
      challan_date: form.challan_date,
      total_item_quantity: totalItemQuantity,
      notes: form.notes.trim() || null,
      lines: [{
        item_id: form.item_id,
        bale_number: form.bale_number.trim(),
        quantity_received: Number(form.quantity_received),
        item_details: form.item_details.map(detail => ({
          item_id: detail.item_id,
          quantity: Number(detail.quantity),
        })),
      }],
    }).subscribe({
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
    const totalItemQuantity = this.form.item_details.length
      ? this.receiptItemTotal(this.form.item_details)
      : Number(this.form.total_item_quantity);
    if (
      this.saving() ||
      !this.form.party_id ||
      !this.form.factory_id ||
      !this.form.lr_number.trim() ||
      !this.form.bale_number.trim() ||
      !this.form.challan_number.trim() ||
      !this.form.challan_date ||
      !this.form.receipt_date ||
      !Number.isInteger(Number(this.form.quantity_received)) ||
      Number(this.form.quantity_received) < 1 ||
      !Number.isInteger(totalItemQuantity) ||
      totalItemQuantity < 1 ||
      (this.form.item_details.length > 0 && !this.receiptItemsValid(this.form.item_details))
    ) {
      this.error.set('Complete the party, factory, LR, bale, challan, quantities, and date fields.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.api.post<Receipt>('/receipts', {
      party_id: this.form.party_id,
      factory_id: this.form.factory_id,
      receipt_date: this.form.receipt_date,
      lr_number: this.form.lr_number.trim(),
      challan_number: this.form.challan_number.trim(),
      challan_date: this.form.challan_date,
      total_item_quantity: totalItemQuantity,
      notes: this.form.notes.trim() || null,
      lines: [{
        item_id: this.form.item_id,
        bale_number: this.form.bale_number.trim(),
        quantity_received: Number(this.form.quantity_received),
        item_details: this.form.item_details.map(detail => ({
          item_id: detail.item_id,
          quantity: Number(detail.quantity),
        })),
      }],
    }).subscribe({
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

  partyName(id: string): string {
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
