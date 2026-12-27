import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { App } from './app';
import { ApiService, Broker, Item, ItemCategory, LegalEntity, Party, Receipt } from './api.service';
import { MasterDataPanelComponent } from './master-data-panel.component';

describe('Master record management', () => {
  const party: Party = { id: 'party', name: 'Customer', phone: null, address: null, gst_number: null, is_active: true };
  const broker: Broker = { id: 'broker', name: 'Broker', phone: null, address: null, default_brokerage_rate: 2, is_active: true };
  const category: ItemCategory = { id: 'category', name: 'Fabric', is_active: true };
  const item: Item = {
    id: 'item', name: 'Saree', parent_item_id: null, category_id: 'category',
    category: 'Fabric', description: null, base_uom: 'PCS', is_active: true,
  };
  const entity: LegalEntity = {
    id: 'entity', legal_name: 'Company', address: null, mobile_number: null, email: null,
    bank_account_holder: null, bank_name: null, bank_branch: null, bank_account_number: null,
    bank_ifsc: null, pan: 'ABCDE1234F', gstin: null, entity_type: 'COMPANY', status: 'ACTIVE',
  };
  const records = new Map<string, Party | Broker | Item | ItemCategory | LegalEntity>([
    ['/parties/party', party], ['/brokers/broker', broker], ['/items/item', item],
    ['/item-categories/category', category], ['/legal-entities/entity', entity],
  ]);
  const api = {
    get: vi.fn(() => of([])),
    patch: vi.fn((path: string, payload: { is_active?: boolean; name?: string }) => {
      const record = records.get(path.replace(/\/status$/, ''));
      if (!record) throw new Error(`Unexpected request: ${path}`);
      return of('legal_name' in record
        ? { ...record, status: payload.is_active ? 'ACTIVE' : 'INACTIVE' }
        : { ...record, ...payload });
    }),
    delete: vi.fn((_path: string) => of(undefined)),
  };

  beforeEach(async () => {
    localStorage.clear();
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: ApiService, useValue: api }],
    }).compileComponents();
  });

  function prepare() {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.token.set('token');
    app.user.set({ id: 'admin', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    app.parties.set([party]);
    app.brokers.set([broker]);
    app.legalEntities.set([entity]);
    app.items.set([item]);
    app.categories.set([category]);
    return { fixture, app, root: fixture.nativeElement as HTMLElement };
  }

  function summaryCounts(root: HTMLElement): string[] {
    return Array.from(root.querySelectorAll('.factory-summary strong'), count => count.textContent?.trim() ?? '');
  }

  it('combines party search, data-derived filters and sorting, and clears them', async () => {
    const { fixture, app, root } = prepare();
    app.activePage.set('parties');
    app.parties.set([
      { ...party, id: 'one', name: 'Zara', phone: '+911234567890', gst_number: 'GST1', address: 'Market Road' },
      { ...party, id: 'two', name: 'Anita', phone: '+911234567891', gst_number: null, address: 'Market Road' },
      { ...party, id: 'three', name: 'Bhavna', phone: null, gst_number: 'GST2', address: 'Station Road', is_active: false },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const search = root.querySelector<HTMLInputElement>('input[name="masterDataSearch"]')!;
    search.value = 'market';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 300));
    fixture.detectChanges();
    expect(root.querySelectorAll('.master-data-table tbody tr')).toHaveLength(2);
    const filter = root.querySelector<HTMLElement>('thead [aria-label="Filter GSTIN"]')!;
    filter.click();
    filter.parentElement!.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    const gstInput = filter.parentElement!.querySelector<HTMLInputElement>('input')!;
    gstInput.value = 'gst1';
    gstInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    filter.parentElement!.querySelector<HTMLButtonElement>('.primary')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.master-data-table tbody')?.textContent).toContain('Zara');
    expect(root.querySelector('.master-data-table tbody')?.textContent).not.toContain('Anita');
    filter.click();
    filter.parentElement!.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    filter.parentElement!.querySelector<HTMLButtonElement>('.column-filter-actions button')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.master-data-table th button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.master-data-table tbody tr:first-child')?.textContent).toContain('Anita');
    root.querySelector<HTMLButtonElement>('.master-clear-filters')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.master-data-table tbody tr')).toHaveLength(3);
    expect(root.querySelector('.master-clear-filters')).toBeNull();
    root.querySelector<HTMLButtonElement>('.parties-add')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.master-data-drawer')).not.toBeNull();
  });

  it('filters every party column and combines filters with pagination, sorting and export', () => {
    const { fixture, app, root } = prepare();
    app.activePage.set('parties');
    app.parties.set(Array.from({ length: 14 }, (_, index) => ({
      ...party,
      id: `party-${index}`,
      name: `Party ${String(index).padStart(2, '0')}`,
      phone: `+91987654${String(index).padStart(4, '0')}`,
      gst_number: `GST-${index % 2}`,
      address: index === 13 ? 'Station Road' : 'Market Road',
      is_active: index !== 13,
    })));
    fixture.detectChanges();
    const panel = fixture.debugElement.query(By.directive(MasterDataPanelComponent)).componentInstance as MasterDataPanelComponent;
    const menu = document.createElement('details');
    const apply = (key: string, value: string) => {
      panel.filterDraft = value;
      panel.applyFilter(key, menu);
    };
    expect(panel.filterColumns.map(column => column.key)).toEqual(['name', 'mobile', 'gstin', 'address', 'status']);
    expect(panel.columnFilterOptions('status')).toEqual(['Active', 'Inactive']);
    for (const [key, value] of [['name', 'party 13'], ['mobile', '0013'], ['gstin', 'gst-1'], ['address', 'station'], ['status', 'Inactive']]) {
      apply(key, value);
      expect(panel.filteredEntries.map(entry => entry.id)).toContain('party-13');
      panel.clearColumnFilter(key, menu);
    }
    apply('address', 'market');
    apply('gstin', 'gst-1');
    apply('status', 'Active');
    panel.onSearchChange('party');
    panel.setSort('name');
    panel.setSort('name');
    panel.pageSize = 3;
    panel.setPage(2);
    expect(panel.pagedEntries.map(entry => entry.name)).toEqual(['Party 05', 'Party 03', 'Party 01']);
    expect(panel.filterValues).toMatchObject({ address: 'market', gstin: 'gst-1', status: 'Active' });
    panel.clearColumnFilter('gstin', menu);
    expect(panel.filterValues['address']).toBe('market');
    expect(panel.filterValues['status']).toBe('Active');
    apply('gstin', 'gst-1');

    let csv = '';
    vi.stubGlobal('Blob', class {
      constructor(parts: string[]) { csv = parts.join(''); }
    });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    panel.exportCsv();
    expect(csv).toContain('Party 11');
    expect(csv).not.toContain('Party 12');
    expect(csv).not.toContain('Party 13');
    expect(csv).toContain('Status');
    click.mockRestore();
    vi.unstubAllGlobals();

    panel.clearFilters();
    fixture.detectChanges();
    expect(panel.filteredEntries).toHaveLength(14);
    expect(panel.page).toBe(1);
    expect(root.querySelector('.master-clear-filters')).toBeNull();
  });

  it.each([
    { page: 'parties' as const, title: 'Parties', description: 'Manage party details' },
    { page: 'items' as const, title: 'Program Types', description: 'Manage products' },
    { page: 'brokers' as const, title: 'Brokers', description: 'Manage brokers' },
    { page: 'entities' as const, title: 'Legal entities', description: 'Manage legal identities' },
  ])('shows a compact icon heading for $title', ({ page, title, description }) => {
    const { fixture, app, root } = prepare();
    app.activePage.set(page);
    fixture.detectChanges();
    const heading = root.querySelector('.factory-heading');
    expect(heading?.querySelector('.factory-heading-icon svg')).not.toBeNull();
    expect(heading?.querySelector('h1')?.textContent).toBe(title);
    expect(heading?.querySelector('.intro-copy')?.textContent).toContain(description);
  });

  it.each([
    { page: 'parties' as const, name: 'Customer', path: '/parties/party' },
    { page: 'brokers' as const, name: 'Broker', path: '/brokers/broker' },
    { page: 'entities' as const, name: 'Company', path: '/legal-entities/entity' },
    { page: 'items' as const, name: 'Saree', path: '/items/item' },
    { page: 'items' as const, name: 'Fabric', path: '/item-categories/category', category: true },
  ])('lets admins manage $name and hides actions from non-admins', ({ page, name, path, category: isCategory }) => {
    const { fixture, app, root } = prepare();
    app.activePage.set(page);
    if (isCategory) app.itemMasterTab.set('categories');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fixture.detectChanges();
    expect(summaryCounts(root)).toEqual(['1', '1', '0']);

    root.querySelector<HTMLElement>(`[aria-label="Actions for ${name}"]`)?.click();
    const deactivate = Array.from(root.querySelectorAll<HTMLButtonElement>('.factory-actions-list button'))
      .find(button => button.textContent?.trim() === 'Deactivate');
    expect(deactivate).toBeDefined();
    deactivate?.click();
    expect(api.patch).toHaveBeenCalledWith(`${path}/status`, { is_active: false });
    fixture.detectChanges();
    expect(root.querySelector('.master-data-status--inactive')).not.toBeNull();
    expect(summaryCounts(root)).toEqual(['1', '0', '1']);
    root.querySelector<HTMLElement>(`[aria-label="Actions for ${name}"]`)?.click();
    fixture.detectChanges();
    const reactivate = Array.from(root.querySelectorAll<HTMLButtonElement>('.factory-actions-list button'))
      .find(button => button.textContent?.trim() === 'Reactivate');
    expect(reactivate).toBeDefined();
    reactivate?.click();
    expect(api.patch).toHaveBeenCalledWith(`${path}/status`, { is_active: true });
    fixture.detectChanges();
    expect(summaryCounts(root)).toEqual(['1', '1', '0']);

    app.user.set({ id: 'staff', email: 'staff@example.com', display_name: 'Staff', role: 'staff', is_active: true });
    fixture.detectChanges();
    expect(root.querySelector('.factory-actions')).toBeNull();
    app.user.set({ id: 'admin', email: 'admin@example.com', display_name: 'Admin', role: 'admin', is_active: true });
    fixture.detectChanges();
    root.querySelector<HTMLElement>(`[aria-label="Actions for ${name}"]`)?.click();
    root.querySelector<HTMLButtonElement>('.factory-actions-delete')?.click();
    expect(api.delete).toHaveBeenCalledWith(path);
    fixture.detectChanges();
    expect(summaryCounts(root)).toEqual(['0', '0', '0']);
    confirm.mockRestore();
  });

  it('shows separate item and category totals independent of table search', () => {
    const { fixture, app, root } = prepare();
    app.activePage.set('items');
    app.items.set([item, { ...item, id: 'inactive-item', is_active: false }]);
    app.categories.set([category, { ...category, id: 'inactive-category', is_active: false }, { ...category, id: 'other' }]);
    fixture.detectChanges();
    expect(summaryCounts(root)).toEqual(['2', '1', '1']);
    const search = root.querySelector<HTMLInputElement>('input[name="masterDataSearch"]')!;
    search.value = 'no matching item';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(summaryCounts(root)).toEqual(['2', '1', '1']);
    app.itemMasterTab.set('categories');
    fixture.detectChanges();
    expect(summaryCounts(root)).toEqual(['3', '2', '1']);
  });

  it('updates category names on existing item entries', () => {
    const { app } = prepare();
    app.selectedRateCategory.set('Fabric');
    app.editItemCategory('category');
    app.itemCategoryForm.name = 'Silk';
    app.saveItemCategory();
    expect(api.patch).toHaveBeenCalledWith('/item-categories/category', { name: 'Silk' });
    expect(app.itemPanelEntries()[0].values?.['category']).toBe('Silk');
    expect(app.selectedRateCategory()).toBe('Silk');
    expect(app.editingItemCategoryId()).toBeNull();
  });

  it('keeps records and shows a useful error when deletion is blocked', () => {
    const { app } = prepare();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.delete.mockReturnValueOnce(throwError(() => ({
      error: { detail: 'Item is used by existing records and cannot be deleted. Deactivate it instead.' },
    })));
    app.deleteMaster('item', 'item');
    expect(app.items()).toEqual([item]);
    expect(app.error()).toContain('Deactivate it instead');
    confirm.mockRestore();
  });

  it('preserves inactive party and item selections only on their existing receipt', () => {
    const { fixture, app, root } = prepare();
    app.parties.set([{ ...party, is_active: false }]);
    app.items.set([{ ...item, is_active: false }]);
    const receipt: Receipt = {
      id: 'receipt', receipt_number: 'R-1', party_id: party.id, factory_id: 'factory',
      receipt_date: '2026-12-18', lr_number: 'LR', challan_number: null, challan_date: null, notes: null,
      lines: [{
        id: 'line', item_id: item.id, bale_number: '1', quantity_received: 1,
        item_details: [{ id: 'detail', item_id: item.id, item_name: item.name, quantity: 1 }],
      }],
    };
    app.receipts.set([receipt]);
    app.openModal();
    app.form.item_details = [{ item_id: '', quantity: 1 }];
    fixture.detectChanges();
    expect(root.querySelector('select[name="party"]')?.textContent).not.toContain('Customer');
    expect(app.selectableSareeItems()).toEqual([]);
    app.closeModal();
    app.openChallanEditor(receipt);
    fixture.detectChanges();
    expect(root.querySelector('select[name="editParty"]')?.textContent).toContain('Customer (Inactive)');
    expect(app.editableReceiptSareeItems()).toEqual([{ ...item, is_active: false }]);
  });
});
